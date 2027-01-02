'use client';

import { REPLAN_PAUSE_MS, roadsSchema } from '@drms/shared';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { ApiCallError, apiCall } from '@/lib/api-client';
import { roadAhead, roadsAlong } from '@/lib/offline/driver-view';
import type { Driving } from './use-driver';

/**
 * The roads of the rest of the trip. Asks only for those this phone does not know yet, and keeps
 * them, so that the mountains without a signal have them too.
 */
export function useRoads(driving: Driving) {
  const { view, link } = driving;
  const { now, later, missing } = useMemo(() => roadAhead(view), [view]);
  const key = missing && JSON.stringify(missing.path);
  const [refused, setRefused] = useState<{ key: string; why: string } | null>(null);
  const [tries, setTries] = useState(0);
  const pause = useRef({ key: '', until: 0 });

  const ask = useEffectEvent(async (asked: string) => {
    if (!missing || (pause.current.key === asked && Date.now() < pause.current.until)) return;
    // Also while the answer is on its way: one question is paid for once.
    pause.current = { key: asked, until: Date.now() + REPLAN_PAUSE_MS };
    const { path, ...body } = missing;
    try {
      const answer = await apiCall(`/trips/${view.trip.id}/drive/roads`, roadsSchema, { method: 'POST', body });
      await driving.keepRoads(roadsAlong(path, answer.lines));
      setRefused(null);
    } catch (error) {
      if (error instanceof ApiCallError && error.code === 'OFFLINE') pause.current.until = 0;
      setRefused({ key: asked, why: error instanceof ApiCallError && error.code !== 'OFFLINE' ? error.message : '' });
    }
  });
  useEffect(() => {
    // Each time everything was sent is a sign of a network, so a question that failed is asked again.
    if (!key || link !== 'ok') return;
    const soon = setTimeout(() => void ask(key));
    return () => clearTimeout(soon);
  }, [key, link, tries]);

  function retry() {
    pause.current.until = 0;
    setRefused(null);
    setTries(tries + 1);
  }

  const failed = Boolean(key) && (refused?.key === key || link === 'waiting' || link === 'signed-out');
  const note = !key ? '' : failed ? (refused?.why ?? '') || 'Chưa có mạng để tải đường đi' : 'Đang tải đường đi';
  // The same arrays as long as nothing changed, because the map draws each new one.
  const rest = later.join('\n');
  return { now: useMemo(() => (now ? [now] : null), [now]), later: useMemo(() => rest.split('\n').filter(Boolean), [rest]), note, failed, retry };
}
export type Roads = ReturnType<typeof useRoads>;
