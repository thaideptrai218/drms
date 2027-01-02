'use client';

import { useEffect, useState } from 'react';
import { hasGoogleMaps, watchRefusal } from '@/lib/google-maps';
import { GoogleRouteMap } from './google-route-map';
import { type RouteMapProps, RouteSketch } from './route-sketch';

export type { MapStop } from './route-sketch';

/** Google's map where there is one, otherwise a sketch that needs neither network nor key. */
export function RouteMap(props: RouteMapProps) {
  const [failed, setFailed] = useState(!hasGoogleMaps);
  useEffect(() => watchRefusal(() => setFailed(true)), []);
  return failed ? <RouteSketch {...props} /> : <GoogleRouteMap {...props} onFail={() => setFailed(true)} />;
}
