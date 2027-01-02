'use client';

import { type Coordinates, decodeLine } from '@drms/shared';
import { type PointerEvent, type ReactNode, useMemo } from 'react';
import type { Here } from '@/lib/use-here';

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
  /** For choosing an order: hears only of stops without a number. */
  onTap?: (id: string) => void;
  /** For looking at a stop: hears of any of them, and null for a tap beside them all. */
  onPick?: (id: string | null) => void;
  /** What lies over the lower end of the map, such as a card about the picked stop. */
  card?: ReactNode;
  /** Roads to follow, with arrows along them. Nothing stands in for those that are missing. */
  lines?: readonly string[] | null;
  /** Roads that come after those, drawn paler. */
  later?: readonly string[] | null;
  /** The roads of another order to compare with, drawn faintly behind. */
  ghost?: readonly string[] | null;
  /** Shows where the driver is and which way they go, with a button to find them again. */
  live?: boolean;
  /** Pixels at the bottom that a sheet lies over. */
  covered?: number;
}

const W = 390;
const H = 330;
/** Free of stops: the back button is at the top, the word about the sketch at the bottom. */
const EDGE = { x: 28, top: 62, bottom: 56 };
/** How far from a stop a finger may land. */
const TAP_RADIUS = 30;

/** Passes a tap on, given how far each stop is from it. */
export function tellTap({ stops, order, onTap, onPick }: Pick<RouteMapProps, 'stops' | 'order' | 'onTap' | 'onPick'>, awayFrom: (stop: MapStop) => number) {
  const near = (among: readonly MapStop[]) => {
    const [nearest] = among.map((stop) => ({ id: stop.id, away: awayFrom(stop) })).sort((a, b) => a.away - b.away);
    return nearest && nearest.away < TAP_RADIUS ? nearest.id : null;
  };
  onPick?.(near(stops));
  const free = onTap && near(stops.filter(({ id }) => !order.includes(id)));
  if (free) onTap(free);
}

/** A sketch of the stops in their true places, and of the roads that are known. It needs no network and no key. */
export function RouteSketch(props: RouteMapProps & { here: Here | null }) {
  const { depot, start = depot, stops, order, height, highlight, current, finished, ghost, lines, later, covered = 0, card, here, onTap, onPick } = props;
  const tappable = onTap || onPick;
  const at = useMemo(() => projection([depot, ...stops.map(({ location }) => location), start]), [depot, stops, start]);
  const begin = at(start);
  const home = at(depot);
  const places = new Map(stops.map(({ id, location }) => [id, at(location)]));
  const road = (each: RouteMapProps['lines']) => each?.flatMap(decodeLine).map((point, i) => `${i ? 'L' : 'M'}${at(point).join(' ')}`).join('');
  const [way, rest, other] = [road(lines), road(later), road(ghost)];
  const number = new Map(order.map((id, i) => [id, i + 1]));
  // The stop that matters most is drawn last, above its neighbours.
  const above = highlight ?? current;
  const drawn = [...stops].sort((a, b) => Number(a.id === above) - Number(b.id === above));

  function tap(event: PointerEvent<SVGSVGElement>) {
    const matrix = event.currentTarget.getScreenCTM();
    if (!matrix) return;
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    tellTap({ stops, order, onTap, onPick }, ({ id }) => Math.hypot(places.get(id)![0] - x, places.get(id)![1] - y));
  }

  return (
    <div className="map" style={{ height }}>
      <svg className="m" style={{ cursor: tappable && 'pointer', height: covered ? `calc(100% - ${covered}px)` : undefined }} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Sơ đồ vị trí ${stops.length} điểm giao`} onPointerUp={tappable && tap}>
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          {other && <path d={other} stroke="#7b8791" strokeWidth="4" opacity=".5" />}
          {rest && <path d={rest} stroke="#8fb0d9" strokeWidth="3" />}
          {way && <path d={way} stroke="#fff" strokeWidth="8" />}
          {way && <path className="way" d={way} stroke="var(--go)" strokeWidth="3.5" />}
        </g>
        {drawn.map(({ id }) => {
          const [x, y] = places.get(id)!;
          const no = number.get(id);
          const color = id === highlight ? 'var(--ink)' : id === current ? 'var(--here)' : finished?.includes(id) ? '#7b8791' : 'var(--go)';
          return (
            <g key={id} transform={`translate(${x} ${y}) scale(${id === above ? 1.35 : 1})`}>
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
        {here && <circle cx={at(here)[0]} cy={at(here)[1]} r="8" fill="var(--go)" stroke="#fff" strokeWidth="3" />}
        <g transform={`translate(${home.join(' ')})`}>
          <rect x="-19" y="-11" width="38" height="22" rx="4" fill="var(--ink)" />
          <text y="5" textAnchor="middle" fontFamily="Barlow" fontWeight="600" fontSize="13" fill="#fff">
            Kho
          </text>
        </g>
      </svg>
      {!covered && <span className="note">{way || rest ? 'Sơ đồ, không phải bản đồ' : 'Sơ đồ vị trí, chưa có đường đi'}</span>}
      {card}
    </div>
  );
}

/** Fits the places into the drawing with north up and without stretching it. */
function projection(places: readonly Coordinates[]) {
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
  return ({ lat, lng }: Coordinates): [number, number] => [round(left + (lng - west) * narrow * scale), round(top + (north - lat) * scale)];
}
