'use client';

import { useState } from 'react';
import { useHere } from '@/lib/use-here';
import { hasMap } from '@/lib/vietmap';
import { type RouteMapProps, RouteSketch } from './route-sketch';
import { VietmapRouteMap } from './vietmap-route-map';

export type { MapStop } from './route-sketch';

/** VIETMAP's map where there is one, otherwise a sketch that needs neither network nor key. */
export function RouteMap(props: RouteMapProps) {
  const [failed, setFailed] = useState(!hasMap);
  const here = useHere(Boolean(props.live));
  return failed ? <RouteSketch {...props} here={here} /> : <VietmapRouteMap {...props} here={here} onFail={() => setFailed(true)} />;
}
