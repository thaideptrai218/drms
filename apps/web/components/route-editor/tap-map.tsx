import { type ReactNode, useMemo } from 'react';
import { type MapStop, RouteMap } from '@/components/map/route-map';
import { Icon } from '@/components/ui/icon';
import type { RouteMapProps } from '@/components/map/route-sketch';

interface TapMapProps {
  depot: RouteMapProps['depot'];
  stops: readonly MapStop[];
  /** The stops tapped so far, in that order. */
  taps: readonly string[];
  onTaps: (taps: string[]) => void;
  disabled?: boolean;
  live?: boolean;
  onBack: () => void;
  /** What to do with the order. */
  children: ReactNode;
}

/** Numbers the stops in the order they are tapped. A second tap takes the number away again. */
export function TapMap({ depot, stops, taps, onTaps, disabled, live, onBack, children }: TapMapProps) {
  const latest = useMemo(() => stops.find(({ id }) => id === taps.at(-1)), [stops, taps]);
  return (
    <>
      <div className="g" style={{ minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        <RouteMap depot={depot} stops={stops} order={taps} height="100%" live={live} onTap={(id) => !disabled && onTaps(taps.includes(id) ? taps.filter((each) => each !== id) : [...taps, id])} />
      </div>
      <button type="button" className="ib fl" style={{ left: 12 }} aria-label="Quay lại" onClick={onBack}>
        <Icon name="back" />
      </button>
      <div className="dock">
        <div className="row sp">
          <div className="g" aria-live="polite">
            <h2>{taps.length ? `Đã chọn ${taps.length} trên ${stops.length} điểm` : 'Chạm khách muốn giao đầu tiên'}</h2>
            <p className="mut s">{latest ? `Mới nhất: ${latest.name}. Chạm lại để bỏ chọn` : 'Rồi chạm lần lượt các khách sau'}</p>
          </div>
          <button type="button" className="ib" aria-label="Bỏ điểm vừa chạm" disabled={!taps.length || disabled} onClick={() => onTaps(taps.slice(0, -1))}>
            <Icon name="undo" />
          </button>
        </div>
        {children}
      </div>
    </>
  );
}
