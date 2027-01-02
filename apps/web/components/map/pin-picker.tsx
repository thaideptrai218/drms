'use client';

import type { Coordinates } from '@drms/shared';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { borrowMap, watchRefusal } from '@/lib/google-maps';

interface PinPickerProps {
  /** Where to open. Without it the whole delivery area is shown. */
  start: Coordinates | null;
  onPick: (location: Coordinates) => void;
  onClose: () => void;
}

/** Hòa Bình city, where the company delivers. */
const AREA = { center: { lat: 20.8172, lng: 105.3376 }, zoom: 11 };
const PROBLEM = 'Chưa mở được bản đồ. Kiểm tra mạng rồi thử lại, hoặc dán link Google Maps.';

/** The map moves under a pin that stays in the middle: easier with a thumb than dragging the pin itself. */
export function PinPicker({ start, onPick, onClose }: PinPickerProps) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [satellite, setSatellite] = useState(false);
  const [failed, setFailed] = useState(false);
  const view = useEffectEvent(() => (start ? { center: start, zoom: 17 } : AREA));
  const close = useEffectEvent(onClose);

  useEffect(() => {
    let gone = false;
    let release: (() => void) | undefined;
    borrowMap(box.current!, view()).then(
      (borrowed) => {
        if (gone) return borrowed.release();
        release = borrowed.release;
        setMap(borrowed.map);
      },
      () => !gone && setFailed(true),
    );
    const forget = watchRefusal(() => setFailed(true));
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => {
      gone = true;
      forget();
      window.removeEventListener('keydown', onKey);
      release?.();
    };
  }, []);

  function pick() {
    const center = map?.getCenter();
    if (!center) return;
    // Six decimals are about 10 cm.
    onPick({ lat: Number(center.lat().toFixed(6)), lng: Number(center.lng().toFixed(6)) });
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
          onClick={() => {
            map?.setMapTypeId(satellite ? 'roadmap' : 'hybrid');
            setSatellite(!satellite);
          }}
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
