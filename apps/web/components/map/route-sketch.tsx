'use client';

import type { Coordinates } from '@drms/shared';
import { type PointerEvent, useMemo } from 'react';

export interface MapStop {
  id: string;
  name: string;
  location: Coordinates;
}

export interface RouteMapProps {
  depot: Coordinates;
  /** Where the way begins when that is not the warehouse. It always ends there. */
  start?: Coordinates;
  /** Every stop; the ones missing from `order` are drawn without a number. */
  stops: readonly MapStop[];
  order: readonly string[];
  height: number | string;
  /** The stop in hand. */
  highlight?: string | null;
  /** Where the driver is heading. */
  current?: string;
  /** Stops that need nothing more. */
  finished?: readonly string[];
  /** Another order to compare with, drawn faintly behind. */
  ghost?: readonly string[] | null;
  /** False while stops are still being chosen. */
  closed?: boolean;
  onTap?: (id: string) => void;
  /** The roads of every leg of `order`, when the road service was asked. Blank ones may not be shown. */
  lines?: readonly string[] | null;
}

const W = 390;
const H = 330;
/** Free of stops: the back button is at the top, the words about the sketch at the bottom. */
const EDGE = { x: 28, top: 62, bottom: 56 };
/** How far from a stop a finger may land. */
export const TAP_RADIUS = 30;

/**
 * A sketch of the stops in their true places, joined by straight lines. It needs no network and no
 * key, and says itself that these are not the roads.
 */
export function RouteSketch({ depot, start = depot, stops, order, height, highlight, current, finished, ghost, closed = true, onTap }: RouteMapProps) {
  const at = useMemo(() => project([depot, ...stops.map(({ location }) => location), start]), [depot, stops, start]);
  const begin = at.at(-1)!;
  const places = new Map(stops.map(({ id }, i) => [id, at[i + 1]!]));
  const line = (ids: readonly string[], close: boolean) =>
    [begin, ...ids.map((id) => places.get(id)!), ...(close ? [at[0]!] : [])].map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('');
  const number = new Map(order.map((id, i) => [id, i + 1]));
  // The stop that matters most is drawn last, above its neighbours.
  const above = highlight ?? current;
  const drawn = [...stops].sort((a, b) => Number(a.id === above) - Number(b.id === above));

  function tap(event: PointerEvent<SVGSVGElement>) {
    const matrix = event.currentTarget.getScreenCTM();
    if (!matrix || !onTap) return;
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const [nearest] = stops
      .filter(({ id }) => !number.has(id))
      .map(({ id }) => ({ id, away: Math.hypot(places.get(id)![0] - x, places.get(id)![1] - y) }))
      .sort((a, b) => a.away - b.away);
    if (nearest && nearest.away < TAP_RADIUS) onTap(nearest.id);
  }

  return (
    <div className="map" style={{ height }}>
      <svg className="m" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Sơ đồ vị trí ${stops.length} điểm giao`} onPointerUp={onTap && tap} style={onTap && { cursor: 'pointer' }}>
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          {ghost && <path d={line(ghost, true)} stroke="#7b8791" strokeWidth="4" opacity=".5" />}
          <path d={line(order, closed)} stroke="#fff" strokeWidth="8" />
          <path d={line(order, closed)} stroke="var(--go)" strokeWidth="3.5" strokeDasharray="7 7" />
        </g>
        {drawn.map(({ id }) => {
          const [x, y] = places.get(id)!;
          const no = number.get(id);
          const color = id === highlight ? 'var(--ink)' : id === current ? 'var(--here)' : finished?.includes(id) ? '#7b8791' : 'var(--go)';
          return (
            <g key={id} transform={`translate(${x} ${y}) scale(${id === above ? 1.6 : 1.25})`}>
              <path d="M-10 11V-3a10 10 0 0120 0V11z" fill="#fff" stroke={color} strokeWidth="2" />
              {no ? (
                <>
                  <path d="M-10-3a10 10 0 0120 0z" fill={color} />
                  <text y="8.500" textAnchor="middle" fontFamily="Barlow Semi Condensed" fontWeight="700" fontSize="11.500" fill="var(--ink)">
                    {no}
                  </text>
                </>
              ) : (
                <circle r="3.500" fill={color} />
              )}
            </g>
          );
        })}
        {start !== depot && <circle cx={begin[0]} cy={begin[1]} r="8" fill="var(--here)" stroke="#fff" strokeWidth="3" />}
        <g transform={`translate(${at[0]!.join(' ')})`}>
          <rect x="-19" y="-11" width="38" height="22" rx="4" fill="var(--ink)" />
          <text y="5" textAnchor="middle" fontFamily="Barlow" fontWeight="600" fontSize="13" fill="#fff">
            Kho
          </text>
        </g>
      </svg>
      <span className="note">Sơ đồ vị trí, không phải đường đi</span>
    </div>
  );
}

/** Fits the places into the drawing with north up and without stretching it. */
function project(places: readonly Coordinates[]): [number, number][] {
  const lats = places.map(({ lat }) => lat);
  const lngs = places.map(({ lng }) => lng);
  const [south, north, west, east] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const narrow = Math.cos((((south + north) / 2) * Math.PI) / 180);
  const width = Math.max((east - west) * narrow, 0.002);
  const tall = Math.max(north - south, 0.002);
  const room = { w: W - EDGE.x * 2, h: H - EDGE.top - EDGE.bottom };
  const scale = Math.min(room.w / width, room.h / tall);
  const left = EDGE.x + (room.w - (east - west) * narrow * scale) / 2;
  const top = EDGE.top + (room.h - (north - south) * scale) / 2;
  const round = (value: number) => Math.round(value * 10) / 10;
  return places.map(({ lat, lng }) => [round(left + (lng - west) * narrow * scale), round(top + (north - lat) * scale)]);
}
