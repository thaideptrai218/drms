'use client';

import '@vietmap/vietmap-gl-js/dist/vietmap-gl.css';
import { type Coordinates, decodeLine } from '@drms/shared';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { type OpenMap, openMap } from '@/lib/vietmap';
import { depotImage, startImage, stoneImage } from './km-marker';
import { addRouteLines, drawLine } from './route-lines';
import { type RouteMapProps, TAP_RADIUS } from './route-sketch';

/** Room for the buttons that float over the top of the map. */
const PADDING = { top: 84, right: 36, bottom: 36, left: 36 };

/** Solid lines are real roads. Dashed ones only join the stops, until the road service was asked about this order. */
export function VietmapRouteMap({ depot, start = depot, stops, order, height, highlight, current, finished, ghost, closed = true, onTap, lines, onFail }: RouteMapProps & { onFail: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<OpenMap | null>(null);
  const failed = useEffectEvent(onFail);
  const roads = lines?.some(Boolean) ? lines : null;

  useEffect(() => {
    let gone = false;
    const opening = openMap(box.current!);
    opening.then(
      (opened) => {
        if (gone) return;
        addRouteLines(opened.map);
        setOpen(opened);
      },
      () => !gone && failed(),
    );
    return () => {
      gone = true;
      opening.then(({ map }) => map.remove(), () => undefined);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const bounds = new open.gl.LngLatBounds();
    for (const { lat, lng } of [depot, start, ...stops.map(({ location }) => location)]) bounds.extend([lng, lat]);
    open.map.fitBounds(bounds, { padding: PADDING, duration: 0, maxZoom: 16 });
  }, [open, depot, start, stops]);

  useEffect(() => {
    if (!open) return;
    const put = (element: HTMLElement, { lat, lng }: Coordinates, above: number, anchor: 'bottom' | 'center') => {
      element.style.zIndex = String(above);
      return new open.gl.Marker({ element, anchor }).setLngLat([lng, lat]).addTo(open.map);
    };
    const number = new Map(order.map((id, i) => [id, i + 1]));
    const markers = stops.map(({ id, location }) => {
      const tone = id === highlight ? 'held' : id === current ? 'current' : finished?.includes(id) ? 'finished' : 'next';
      return put(stoneImage(number.get(id), tone), location, tone === 'held' || tone === 'current' ? 1_000 : (number.get(id) ?? 500), 'bottom');
    });
    markers.push(put(depotImage(), depot, 900, 'center'));
    if (start !== depot) markers.push(put(startImage(), start, 950, 'center'));
    return () => markers.forEach((marker) => marker.remove());
  }, [open, depot, start, stops, order, highlight, current, finished]);

  useEffect(() => {
    if (!open) return;
    const places = new Map(stops.map(({ id, location }) => [id, location]));
    const path = (ids: readonly string[], back: boolean) => [start, ...ids.map((id) => places.get(id)!), ...(back ? [depot] : [])];
    drawLine(open.map, 'ghost', ghost ? path(ghost, true) : []);
    drawLine(open.map, 'road', roads?.flatMap(decodeLine) ?? []);
    drawLine(open.map, 'dash', roads || !order.length ? [] : path(order, closed));
  }, [open, depot, start, stops, order, ghost, closed, roads]);

  const tapAt = useEffectEvent((x: number, y: number) => {
    const [nearest] = stops
      .filter(({ id }) => !order.includes(id))
      .map(({ id, location }) => {
        const at = open!.map.project([location.lng, location.lat]);
        // The stone stands on the place, so its middle is a little higher.
        return { id, away: Math.hypot(at.x - x, at.y - 17 - y) };
      })
      .sort((a, b) => a.away - b.away);
    if (nearest && nearest.away < TAP_RADIUS) onTap?.(nearest.id);
  });
  const tappable = onTap !== undefined;
  useEffect(() => {
    if (!open || !tappable) return;
    open.map.getCanvas().style.cursor = 'pointer';
    open.map.on('click', ({ point }) => tapAt(point.x, point.y));
  }, [open, tappable]);

  return (
    <div className="map" style={{ height }} role="img" aria-label={`Bản đồ ${stops.length} điểm giao`}>
      <div ref={box} className="gm" />
      {open && !roads && order.length > 0 && <span className="note up">Nét đứt chỉ nối các điểm, không phải đường đi</span>}
    </div>
  );
}
