'use client';

import '@vietmap/vietmap-gl-js/dist/vietmap-gl.css';
import { type Coordinates, decodeLine } from '@drms/shared';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/ui/icon';
import { allowCompass } from '@/lib/compass';
import { currentPosition } from '@/lib/current-position';
import { splitRoad } from '@/lib/split-road';
import { useToast } from '@/lib/toast';
import type { Here } from '@/lib/use-here';
import { type OpenMap, openMap } from '@/lib/vietmap';
import { depotImage, startImage, stoneImage } from './km-marker';
import { addRouteLines, drawLine } from './route-lines';
import { type RouteMapProps, tellTap } from './route-sketch';
import { useLiveDot } from './use-live-dot';

/** Room for the buttons that float over the map: at the top, and on the right of a live one. */
const PADDING = { top: 84, right: 36, bottom: 36, left: 36 };
const BUTTONS = 84;
/** Height of the card about a stop, with some air above it. */
const CARD = 225;

const draw = (lines: RouteMapProps['lines']) => lines?.flatMap(decodeLine) ?? [];

interface VietmapRouteMapProps extends RouteMapProps {
  here: Here | null;
  onFail: () => void;
}

/** Only roads are drawn. Without them the numbers alone say the order. */
export function VietmapRouteMap(props: VietmapRouteMapProps) {
  const { depot, start = depot, stops, order, height, highlight, current, finished, ghost, lines, later, live, covered = 0, card, here, onTap, onPick, onFail } = props;
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<OpenMap | null>(null);
  /** True from when a person moved the map until they ask for the whole route again. */
  const moved = useRef(false);
  const toast = useToast();
  const failed = useEffectEvent(onFail);
  const dot = useLiveDot(open, here, covered);
  const takeOver = useEffectEvent(() => {
    moved.current = true;
    dot.stop();
  });

  useEffect(() => {
    let gone = false;
    const opening = openMap(box.current!);
    opening.then(
      (opened) => {
        if (gone) return;
        addRouteLines(opened.map);
        opened.map.on('dragstart', () => takeOver());
        // The map also zooms by itself; only fingers and wheels bring an event along.
        opened.map.on('zoomstart', ({ originalEvent }: { originalEvent?: unknown }) => originalEvent && takeOver());
        setOpen(opened);
      },
      () => !gone && failed(),
    );
    return () => {
      gone = true;
      opening.then(({ map }) => map.remove(), () => undefined);
    };
  }, []);

  function fit(duration: number) {
    if (!open) return;
    const bounds = new open.gl.LngLatBounds();
    for (const { lat, lng } of [depot, start, ...stops.map(({ location }) => location)]) bounds.extend([lng, lat]);
    open.map.fitBounds(bounds, { padding: { ...PADDING, right: live ? BUTTONS : PADDING.right, bottom: PADDING.bottom + covered }, duration, maxZoom: 16 });
  }
  const settle = useEffectEvent(() => {
    if (!moved.current) fit(0);
  });
  useEffect(() => settle(), [open, depot, start, stops, covered]);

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
    drawLine(open.map, 'ghost', draw(ghost));
    drawLine(open.map, 'later', draw(later));
  }, [open, ghost, later]);

  const road = useMemo(() => draw(lines), [lines]);
  useEffect(() => {
    if (!open) return;
    const { driven, ahead } = splitRoad(road, here);
    drawLine(open.map, 'driven', driven);
    drawLine(open.map, 'road', ahead);
  }, [open, road, here]);

  // The card must not hide the very stop it is about.
  const uncover = useEffectEvent((id: string) => {
    const place = stops.find((stop) => stop.id === id)?.location;
    if (!place || !card) return;
    const room = Math.max(PADDING.top, open!.map.getContainer().clientHeight - covered - CARD);
    const { y } = open!.map.project([place.lng, place.lat]);
    if (y > room) open!.map.panBy([0, y - room], { duration: 300 });
  });
  useEffect(() => {
    if (open && highlight) uncover(highlight);
  }, [open, highlight]);

  function pick(id: string | null) {
    if (id) dot.stop();
    onPick?.(id);
  }
  const tapAt = useEffectEvent((x: number, y: number) =>
    tellTap({ stops, order, onTap, onPick: onPick && pick }, ({ location }) => {
      const at = open!.map.project([location.lng, location.lat]);
      // The stone stands on the place, so its middle is a little higher.
      return Math.hypot(at.x - x, at.y - 12 - y);
    }),
  );
  const tappable = Boolean(onTap || onPick);
  useEffect(() => {
    if (!open || !tappable) return;
    open.map.getCanvas().style.cursor = 'pointer';
    open.map.on('click', ({ point }) => tapAt(point.x, point.y));
  }, [open, tappable]);

  function showMe() {
    allowCompass();
    moved.current = true;
    dot.follow();
    // Following starts by itself once there is a position. Asking here is only to say what is in the way.
    if (!here) currentPosition().catch((error: Error) => toast(error.message));
  }

  return (
    <div className="map" style={{ height }} role={live || card ? 'group' : 'img'} aria-label={`Bản đồ ${stops.length} điểm giao`}>
      <div ref={box} className="gm" />
      {live && open && (
        <div className="mapbtns">
          <button
            type="button"
            className="ib"
            aria-label="Xem cả tuyến trên bản đồ"
            onClick={() => {
              moved.current = false;
              dot.stop();
              fit(500);
            }}
          >
            <Icon name="road" />
          </button>
          <button type="button" className="ib" aria-label="Vị trí của tôi" aria-pressed={dot.following} onClick={showMe}>
            <Icon name="here" />
          </button>
        </div>
      )}
      {card}
    </div>
  );
}
