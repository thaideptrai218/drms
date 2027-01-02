'use client';

import {
  type Coordinates,
  type DriverStop,
  guessKm,
  guessMinutes,
  MAX_ACCURACY_M,
  type PricedOrder,
  REPLAN_PAUSE_MS,
  replanSchema,
  sketchFrom,
} from '@drms/shared';
import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import { apiCall, errorMessage } from '@/lib/api-client';
import { idsOf, lastPlace } from '@/lib/offline/driver-view';
import { type Position, positionNow } from '@/lib/offline/position';
import type { Driving } from '../use-driver';

/** Where the rest of the way begins, and how to say so. */
export interface Start {
  at: Coordinates;
  label: string;
}

/** Finds out where the driver is. A poor position is never used without asking. */
export function useStart({ view }: Driving) {
  const [position, setPosition] = useState<Position>();
  const [trusted, setTrusted] = useState<boolean>();
  useEffect(() => {
    let gone = false;
    void positionNow().then((found) => !gone && setPosition(found));
    return () => {
      gone = true;
    };
  }, []);

  const last = lastPlace(view);
  const gps = position?.gps;
  const good = gps && (gps.accuracyM <= MAX_ACCURACY_M || trusted);
  const unsure = gps && !good && trusted === undefined;
  const { lat, lng } = good ? gps : last.location;
  const label = good ? 'Từ chỗ đang đứng' : last.name ? `Từ ${last.name}, khách vừa ghé` : 'Từ kho, vì chưa lấy được vị trí';
  const ready = position !== undefined && !unsure;
  const start = useMemo((): Start | undefined => (ready ? { at: { lat, lng }, label } : undefined), [ready, lat, lng, label]);
  return { start, unsure: unsure ? { accuracyM: gps.accuracyM, answer: setTrusted } : undefined };
}

export interface Answer {
  now: PricedOrder;
  next: PricedOrder;
  /** False for a guess made on this phone. */
  exact: boolean;
  /** Why it is only a guess. */
  why?: string;
}

/** Answers of the last minute by question, so that asking again and again costs nothing. */
const recent = new Map<string, { at: number; answer: unknown }>();
async function once<T>(key: string, ask: () => Promise<T>): Promise<T> {
  const known = recent.get(key);
  if (known && Date.now() - known.at < REPLAN_PAUSE_MS) return known.answer as T;
  const answer = await ask();
  recent.set(key, { at: Date.now(), answer });
  return answer;
}
const NOT_SENT = 'Chưa có mạng nên chưa tính theo đường thật được.';

/** Everything on this phone goes to the server first, so that both talk about the same stops. */
async function online<T>(driving: Driving, work: () => Promise<T>, instead: (why: string) => T): Promise<T> {
  try {
    return (await driving.flush()) ? await work() : instead(NOT_SENT);
  } catch (error) {
    return instead(errorMessage(error));
  }
}

function sketchAnswer(from: Coordinates, stops: readonly DriverStop[], depot: Coordinates, keepFirst: boolean, why: string): Answer {
  const price = (order: readonly DriverStop[]): PricedOrder => {
    const km = guessKm([from, ...order.map(({ location }) => location), depot]);
    return { order: idsOf(order), legs: [], km, minutes: guessMinutes(km) };
  };
  const now = price(stops);
  const next = price(sketchFrom(from, stops, depot, keepFirst));
  return { now, next: now.minutes <= next.minutes ? now : next, exact: false, why };
}

/** Compares the order as it is with the best one from `start`. Undefined while that is being worked out. */
export function useReplan(driving: Driving, start: Start | undefined, keepFirst: boolean) {
  const [tries, setTries] = useState(0);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const { trip, remaining } = driving.view;
  const order = idsOf(remaining);
  const body = { order, skip: [], keepFirst };
  const asked = `${trip.id} ${JSON.stringify(body)}`;
  const key = `${asked} ${tries}`;
  const ask = useEffectEvent(async (from: Coordinates) =>
    online(
      driving,
      async () => ({ ...(await once(asked, () => apiCall(`/trips/${trip.id}/drive/replan`, replanSchema, { method: 'POST', body: { from, ...body } }))), exact: true }),
      (why): Answer => sketchAnswer(from, remaining, trip.depot.location, keepFirst, why),
    ),
  );
  useEffect(() => {
    if (!start) return;
    let gone = false;
    void ask(start.at).then((answer) => !gone && setAnswers((old) => ({ ...old, [key]: answer })));
    return () => {
      gone = true;
    };
  }, [start, key]);
  return { answer: answers[key], retry: () => setTries(tries + 1) };
}
