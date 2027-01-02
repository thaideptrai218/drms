'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { watchHeading } from '@/lib/compass';
import type { Here } from '@/lib/use-here';
import type { OpenMap } from '@/lib/vietmap';
import { hereMarker } from './km-marker';

/** Near enough to read the names of the streets. */
const CLOSE = 15;

/** The driver on the map, turned the way they go, and the map that follows them when asked to. */
export function useLiveDot(open: OpenMap | null, here: Here | null, covered: number) {
  const [following, setFollowing] = useState(false);
  const dot = useRef<{ move: (to: Here) => void; turn: (degrees: number | null) => void }>(null);
  const compass = useRef<number | null>(null);
  const turn = useEffectEvent(() => dot.current?.turn(here?.course ?? compass.current));
  const shown = here !== null;

  useEffect(() => {
    if (!open || !shown) return;
    const { element, turn: face } = hereMarker();
    const marker = new open.gl.Marker({ element, anchor: 'center' }).setLngLat([0, 0]).addTo(open.map);
    dot.current = { move: ({ lat, lng }) => marker.setLngLat([lng, lat]), turn: face };
    const stop = watchHeading((degrees) => {
      compass.current = degrees;
      turn();
    });
    return () => {
      stop();
      marker.remove();
      dot.current = null;
    };
  }, [open, shown]);

  useEffect(() => {
    if (!here) return;
    dot.current?.move(here);
    turn();
  }, [open, here]);

  useEffect(() => {
    if (!open || !here || !following) return;
    open.map.easeTo({ center: [here.lng, here.lat], offset: [0, -covered / 2], duration: 500 });
  }, [open, here, following, covered]);

  return {
    following,
    stop: () => setFollowing(false),
    follow: () => {
      // The effect above brings the place to the middle.
      if (open) open.map.setZoom(Math.max(open.map.getZoom(), CLOSE));
      setFollowing(true);
    },
  };
}
