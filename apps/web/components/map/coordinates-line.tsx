'use client';

import { type Coordinates, formatCoordinates } from '@drms/shared';
import { useToast } from '@/lib/toast';

/** Coordinates to read out or check, with a button that copies exactly what is shown. */
export function CoordinatesLine({ location }: { location: Coordinates }) {
  const toast = useToast();
  const text = formatCoordinates(location);
  return (
    <span className="row" style={{ gap: '0 4px', flexWrap: 'wrap', whiteSpace: 'nowrap' }}>
      <span className="num">{text}</span>
      <button type="button" className="lk" aria-label="Chép tọa độ" onClick={() => navigator.clipboard.writeText(text).then(() => toast('Đã chép tọa độ'), () => toast('Chưa chép được. Giữ tay vào dãy số để chép.'))}>
        Chép
      </button>
    </span>
  );
}
