'use client';

import { decodeLine } from '@drms/shared';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { borrowMap } from '@/lib/google-maps';
import { depotIcon, stoneIcon } from './km-marker';
import type { RouteMapProps } from './route-sketch';

const GO = '#0b4ea2';
/** Room for the buttons that float over the top of the map. */
const PADDING = { top: 84, right: 36, bottom: 36, left: 36 };

/** Solid lines are Google's roads. Dashed ones only join the stops, until Google was asked about this order. */
export function GoogleRouteMap({ depot, start = depot, stops, order, height, highlight, current, finished, ghost, closed = true, onTap, lines, onFail }: RouteMapProps & { onFail: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const tapped = useEffectEvent((id: string) => onTap?.(id));
  const failed = useEffectEvent(onFail);

  useEffect(() => {
    let gone = false;
    let release: (() => void) | undefined;
    borrowMap(box.current!).then(
      (borrowed) => {
        if (gone) return borrowed.release();
        release = borrowed.release;
        setMap(borrowed.map);
      },
      () => !gone && failed(),
    );
    return () => {
      gone = true;
      release?.();
    };
  }, []);

  useEffect(() => {
    if (!map) return;
    const bounds = new google.maps.LatLngBounds();
    for (const place of [depot, start, ...stops.map(({ location }) => location)]) bounds.extend(place);
    map.fitBounds(bounds, PADDING);
  }, [map, depot, start, stops]);

  useEffect(() => {
    if (!map) return;
    const number = new Map(order.map((id, i) => [id, i + 1]));
    const markers = stops.map(({ id, location }) => {
      const tone = id === highlight ? 'held' : id === current ? 'current' : finished?.includes(id) ? 'finished' : 'next';
      // No title: Google has no need to know who lives there.
      const marker = new google.maps.Marker({ map, position: location, icon: stoneIcon(number.get(id), tone), zIndex: tone === 'held' || tone === 'current' ? 1_000 : (number.get(id) ?? 500), clickable: !number.has(id) });
      marker.addListener('click', () => tapped(id));
      return marker;
    });
    markers.push(new google.maps.Marker({ map, position: depot, icon: depotIcon(), clickable: false, zIndex: 900 }));
    if (start !== depot) {
      const icon = { path: google.maps.SymbolPath.CIRCLE, scale: 8, fillColor: '#c8102e', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 3 };
      markers.push(new google.maps.Marker({ map, position: start, icon, clickable: false, zIndex: 950 }));
    }
    return () => markers.forEach((marker) => marker.setMap(null));
  }, [map, depot, start, stops, order, highlight, current, finished]);

  useEffect(() => {
    if (!map) return;
    const places = new Map(stops.map(({ id, location }) => [id, location]));
    const path = (ids: readonly string[], back: boolean) => [start, ...ids.map((id) => places.get(id)!), ...(back ? [depot] : [])];
    const drawn: google.maps.Polyline[] = [];
    const draw = (options: google.maps.PolylineOptions) => drawn.push(new google.maps.Polyline({ map, clickable: false, ...options }));
    if (ghost) draw({ path: path(ghost, true), strokeColor: '#7b8791', strokeWeight: 4, strokeOpacity: 0.5, zIndex: 1 });
    if (lines) {
      const road = lines.flatMap(decodeLine);
      draw({ path: road, strokeColor: '#fff', strokeWeight: 9, zIndex: 2 });
      draw({ path: road, strokeColor: GO, strokeWeight: 5, zIndex: 3 });
    } else {
      const dash = { path: 'M0-1V1', strokeOpacity: 1, strokeColor: GO, strokeWeight: 4, scale: 2.5 };
      draw({ path: path(order, closed), strokeOpacity: 0, icons: [{ icon: dash, offset: '0', repeat: '14px' }], zIndex: 3 });
    }
    return () => drawn.forEach((line) => line.setMap(null));
  }, [map, depot, start, stops, order, ghost, closed, lines]);

  return (
    <div className="map" style={{ height }} role="img" aria-label={`Bản đồ ${stops.length} điểm giao`}>
      <div ref={box} className="gm" />
      {map && !lines && order.length > 0 && <span className="note up">Nét đứt chỉ nối các điểm, không phải đường đi</span>}
    </div>
  );
}
