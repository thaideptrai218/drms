'use client';

import '@vietmap/vietmap-gl-js/dist/vietmap-gl.css';
import type { Coordinates } from '@drms/shared';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { type OpenMap, openMap, readStyle } from '@/lib/vietmap';

interface PinPickerProps {
  /** Where to open. Without it the whole delivery area is shown. */
  start: Coordinates | null;
  onPick: (location: Coordinates) => void;
  onClose: () => void;
}

/** Hòa Bình city, where the company delivers. */
const AREA = { center: { lat: 20.8172, lng: 105.3376 }, zoom: 10 };
const PROBLEM = 'Chưa mở được bản đồ. Kiểm tra mạng rồi thử lại, hoặc dán link Google Maps.';

/** The map moves under a pin that stays in the middle: easier with a thumb than dragging the pin itself. */
export function PinPicker({ start, onPick, onClose }: PinPickerProps) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<OpenMap['map'] | null>(null);
  const [satellite, setSatellite] = useState(false);
  const [failed, setFailed] = useState(false);
  const view = useEffectEvent(() => (start ? { center: start, zoom: 16 } : AREA));
  const close = useEffectEvent(onClose);

  useEffect(() => {
    let gone = false;
    const opening = openMap(box.current!, view());
    opening.then(
      (opened) => !gone && setMap(opened.map),
      () => !gone && setFailed(true),
    );
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => {
      gone = true;
      window.removeEventListener('keydown', onKey);
      opening.then((opened) => opened.map.remove(), () => undefined);
    };
  }, []);

  async function look() {
    const next = satellite ? 'roads' : 'satellite';
    const style = await readStyle(next).catch(() => undefined);
    // The other look is a help, not a need: without it the map stays as it is.
    if (!style) return;
    map?.setStyle(style);
    setSatellite(!satellite);
  }

  function pick() {
    const center = map?.getCenter();
    if (!center) return;
    // Six decimals are about 10 cm.
    onPick({ lat: Number(center.lat.toFixed(6)), lng: Number(center.lng.toFixed(6)) });
  }

  return (
    <div className="ov pinpick" role="dialog" aria-modal="true" aria-label="Chọn điểm trên bản đồ">
      <div className="map g">
        <div ref={box} style={{ position: 'absolute', inset: 0 }} />
        {map && !failed && (
          <svg className="centerpin" viewBox="0 0 32 42" aria-hidden="true">
            <path d="M16 41S31 25 31 15A15 15 0 001 15c0 10 15 26 15 26z" fill="var(--ink)" stroke="#fff" strokeWidth="2" />
            <circle cx="16" cy="15" r="5" fill="#fff" />
          </svg>
        )}
        {failed && (
          <p className="pad" role="alert" style={{ paddingTop: 96 }}>
            {PROBLEM}
          </p>
        )}
        <button type="button" className="ib fl" style={{ left: 12 }} aria-label="Đóng bản đồ" onClick={onClose}>
          <Icon name="x" />
        </button>
        <button
          type="button"
          className="tbw fl"
          style={{ right: 12 }}
          aria-pressed={satellite}
          disabled={!map}
          onClick={() => void look()}
        >
          {satellite ? 'Bản đồ' : 'Vệ tinh'}
        </button>
      </div>
      <div className="dock">
        <p className="mut">Kéo bản đồ cho mũi ghim chỉ đúng cửa vào.</p>
        <Button disabled={!map || failed} onClick={pick}>
          Lấy điểm này
        </Button>
      </div>
    </div>
  );
}
