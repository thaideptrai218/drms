'use client';

import { useState } from 'react';
import { hasMap } from '@/lib/vietmap';
import { type RouteMapProps, RouteSketch } from './route-sketch';
import { VietmapRouteMap } from './vietmap-route-map';

export type { MapStop } from './route-sketch';

/** VIETMAP's map where there is one, otherwise a sketch that needs neither network nor key. */
export function RouteMap(props: RouteMapProps) {
  const [failed, setFailed] = useState(!hasMap);
  return failed ? <RouteSketch {...props} /> : <VietmapRouteMap {...props} onFail={() => setFailed(true)} />;
}
