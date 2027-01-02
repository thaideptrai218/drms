'use client';

import { type Coordinates, MAX_ACCURACY_M } from '@drms/shared';
import { useEffect, useState } from 'react';

export interface Here extends Coordinates {
  /** Which way the vehicle goes, in degrees from north. Null when it stands or crawls. */
  course: number | null;
}

/** Slower than this, GPS only guesses the direction. */
const MOVING_MPS = 2;

/** Follows the position while `on`. Null until there is one that is good enough to show. */
export function useHere(on: boolean) {
  const [here, setHere] = useState<Here | null>(null);
  useEffect(() => {
    if (!on || !navigator.geolocation) return;
    const watch = navigator.geolocation.watchPosition(
      ({ coords: { latitude: lat, longitude: lng, accuracy, heading, speed } }) => {
        if (accuracy > MAX_ACCURACY_M) return;
        const moving = heading !== null && !Number.isNaN(heading) && (speed ?? 0) >= MOVING_MPS;
        setHere({ lat, lng, course: moving ? heading : null });
      },
      // The button on the map says what is wrong.
      () => undefined,
      { enableHighAccuracy: true, maximumAge: 5_000 },
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, [on]);
  return here;
}
