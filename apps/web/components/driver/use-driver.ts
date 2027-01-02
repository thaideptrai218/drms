'use client';

import { type DeliveryEvent, driverTripSchema, recordedEventSchema, tripListSchema } from '@drms/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { z } from 'zod';
import { ApiCallError, apiCall, apiGet, apiSend, errorMessage } from '@/lib/api-client';
import type { DeviceTrip, Driver, Nudge, PendingOrder } from '@/lib/offline/db';
import { addEvents, addRoads, type Device, forgetTrip, keepTrip, readDevice, readDriver, rememberDriver, setFocus, setNudge, setOrder } from '@/lib/offline/device';
import { nudgeAfter, viewOf } from '@/lib/offline/driver-view';
import type { Position } from '@/lib/offline/position';
import { dropScreen } from '@/lib/offline/readiness';
import { type SyncApi, syncDevice } from '@/lib/offline/sync';
import { loadMe } from '@/lib/session';

const api: SyncApi = {
  me: async () => (await apiGet('/auth/me', z.object({ id: z.string() }))).id,
  send: async (tripId, event) => (await apiCall(`/trips/${tripId}/events`, recordedEventSchema, { method: 'POST', body: event })).verdict,
  reorder: async (tripId, input) => (await apiCall(`/trips/${tripId}/drive/order`, z.object({ routeNo: z.int() }), { method: 'PUT', body: input })).routeNo,
  trip: (tripId) => apiGet(`/trips/${tripId}/drive`, driverTripSchema),
};

const FIRST_RETRY_MS = 5_000;
const LAST_RETRY_MS = 60_000;
export const NOT_SAVED = 'Chưa lưu được trên máy này, có thể do máy đầy. Xóa bớt ảnh hoặc ứng dụng rồi bấm lại.';

/** `signed-out`: everything goes on working, but nothing is sent until the person signs in again. */
type Link = 'ok' | 'sending' | 'waiting' | 'signed-out';
type Draft = Pick<DeliveryEvent, 'invoiceId' | 'outcome' | 'reason' | 'date' | 'replaces' | 'moveTo'>;

/** One tab sends at a time. Older phones without locks send twice at worst, which the server notices. */
const oneAtATime = (work: () => Promise<void>) =>
  navigator.locks ? navigator.locks.request('drms-sync', { ifAvailable: true }, (lock) => (lock ? work() : undefined)) : work();

/**
 * The trip in hand, read from this phone first. The server is asked afterwards, and only what the
 * phone does not have yet depends on its answer.
 */
export function useDriver() {
  const [driver, setDriver] = useState<Driver>();
  const [device, setDevice] = useState<Device>({ held: null, events: [] });
  const [link, setLink] = useState<Link>('ok');
  const [problem, setProblem] = useState('');
  const [slow, setSlow] = useState(false);
  const channel = useRef<BroadcastChannel>(undefined);
  const pause = useRef(FIRST_RETRY_MS);
  /** Goes up whenever a try has ended. */
  const [tries, setTries] = useState(0);
  const view = useMemo(() => viewOf(device), [device]);

  const reload = useCallback(async (userId: string, tell = true) => {
    setDevice(await readDevice(userId));
    if (tell) channel.current?.postMessage('changed');
  }, []);

  const sync = useCallback(
    async (userId: string) => {
      await oneAtATime(async () => {
        setLink('sending');
        const result = await syncDevice(userId, api, () => void reload(userId));
        await reload(userId);
        setLink(result === 'signed-out' ? 'signed-out' : result === 'later' ? 'waiting' : 'ok');
        if (result === 'over') {
          await dropScreen();
          window.location.replace('/chuyen');
        }
        if (result !== 'later') pause.current = FIRST_RETRY_MS;
      });
      setTries((n) => n + 1);
    },
    [reload],
  );

  const open = useCallback(
    async (signal: AbortSignal) => {
      setProblem('');
      let known: Driver | undefined;
      let held: DeviceTrip | null = null;
      try {
        known = await readDriver();
        if (known) ({ held } = await readDevice(known.id));
      } catch {
        // Storage is blocked. The trip can still be shown from the server; saving will say so.
      }
      if (signal.aborted) return;
      const driving = known && held?.trip.status === 'running';
      if (known && driving) {
        setDriver(known);
        await reload(known.id, false);
      }
      try {
        const me = await loadMe(signal, () => setSlow(true));
        setSlow(false);
        if (known?.id !== me.id) {
          await rememberDriver(me);
          ({ held } = await readDevice(me.id));
        }
        if (held?.trip.status !== 'running') {
          const asked = new URLSearchParams(window.location.search).get('chuyen');
          const running = (await apiGet('/trips', tripListSchema, signal)).open.find(({ status, assignee }) => status === 'running' && assignee.id === me.id);
          const id = running?.id ?? asked;
          if (!id) return window.location.replace('/chuyen');
          const trip = await api.trip(id);
          if (trip.status !== 'ready' && trip.status !== 'running') return window.location.replace(`/chuyen/${id}`);
          await keepTrip(me.id, trip);
        }
        if (signal.aborted) return;
        setDriver(me);
        await reload(me.id);
        await sync(me.id);
      } catch (error) {
        if (signal.aborted) return;
        setSlow(false);
        const signedOut = error instanceof ApiCallError && error.code === 'AUTH_REQUIRED';
        if (!driving) return signedOut ? window.location.replace('/dang-nhap?tai-xe') : setProblem(error instanceof ApiCallError ? error.message : NOT_SAVED);
        setLink(signedOut ? 'signed-out' : 'waiting');
      }
    },
    [reload, sync],
  );

  const attempt = useRef<AbortController>(undefined);
  const start = useCallback(() => {
    attempt.current?.abort();
    attempt.current = new AbortController();
    void open(attempt.current.signal);
  }, [open]);
  useEffect(() => {
    const first = setTimeout(start);
    return () => {
      clearTimeout(first);
      attempt.current?.abort();
    };
  }, [start]);

  const userId = driver?.id;
  useEffect(() => {
    if (!userId || link !== 'waiting') return;
    const timer = setTimeout(() => void sync(userId), pause.current);
    pause.current = Math.min(pause.current * 2, LAST_RETRY_MS);
    return () => clearTimeout(timer);
  }, [userId, link, tries, sync]);

  useEffect(() => {
    if (!userId) return;
    const again = () => {
      if (document.visibilityState === 'visible') void sync(userId);
    };
    channel.current = new BroadcastChannel('drms-driver');
    channel.current.onmessage = () => void reload(userId, false);
    window.addEventListener('online', again);
    document.addEventListener('visibilitychange', again);
    return () => {
      channel.current?.close();
      window.removeEventListener('online', again);
      document.removeEventListener('visibilitychange', again);
    };
  }, [userId, sync, reload]);

  /** Writes to the phone and then tries to send. Throws a message for people when it was not written. */
  async function write(work: (userId: string) => Promise<void>) {
    try {
      await work(userId!);
    } catch {
      throw new Error(NOT_SAVED);
    }
    await reload(userId!);
    pause.current = FIRST_RETRY_MS;
    void sync(userId!);
  }

  return {
    driver,
    view,
    events: device.events,
    link,
    problem,
    slow,
    retry: start,
    sync: () => void sync(userId!),
    /** Resolves to the ids of the new events once they are safely on this phone. */
    async record(drafts: Draft[], position: Position, next?: { order?: PendingOrder; nudge: Nudge | null }) {
      const at = new Date().toISOString();
      const events = drafts.map((draft): DeliveryEvent => ({ id: crypto.randomUUID(), at, ...position, ...draft }));
      await write((id) => addEvents(id, view!.trip.id, events, next ?? { nudge: nudgeAfter(view!, events) }));
      return events;
    },
    reorder: (order: PendingOrder | null, nudge?: Nudge | null) => write((id) => setOrder(id, order, nudge)),
    /** Asks about the way later, or stops asking. Not worth a message when it fails either. */
    async remind(nudge: Nudge | null) {
      await setNudge(userId!, nudge).catch(() => undefined);
      await reload(userId!);
    },
    /** Only for the map, so a phone without room just asks again. */
    async keepRoads(roads: Record<string, string>) {
      await addRoads(userId!, view!.trip.id, roads).catch(() => undefined);
      await reload(userId!);
    },
    /** True once the server knows everything this phone does. Waits for a send that is already under way. */
    async flush() {
      for (let tries = 0; tries < 8; tries += 1) {
        await sync(userId!);
        const { held, events } = await readDevice(userId!);
        if (!held?.order && !events.some(({ state }) => state === 'waiting')) return true;
        if (!navigator.onLine) return false;
        await new Promise((resolve) => setTimeout(resolve, 400));
      }
      return false;
    },
    /** Only a convenience, so not worth a message when it fails. */
    async look(focus: DeviceTrip['focus']) {
      await setFocus(userId!, focus).catch(() => undefined);
      await reload(userId!);
    },
    async begin() {
      const { id, version } = view!.trip;
      const trip = await apiCall(`/trips/${id}/start`, driverTripSchema, { method: 'POST', body: { version } });
      await write((user) => keepTrip(user, trip));
    },
    async complete(open: string[]) {
      await apiSend('POST', `/trips/${view!.trip.id}/complete`, { open });
      await forgetTrip(userId!);
      await dropScreen();
      window.location.replace('/chuyen');
    },
  };
}
export type DriverState = ReturnType<typeof useDriver>;
/** The same, once a trip is there. */
export type Driving = DriverState & { view: NonNullable<DriverState['view']>; driver: Driver };

export const messageOf = (error: unknown) => (error instanceof ApiCallError ? errorMessage(error) : (error as Error).message);
