'use client';

import { type CatalogPoint, type Coordinates, distanceM, formatCoordinates, type ScanCatalog } from '@drms/shared';
import { useState } from 'react';
import { CustomerPhoto } from '@/components/customers/customer-photo';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';

interface UnknownPlaceProps {
  catalog: ScanCatalog;
  location: Coordinates;
  tripId: string;
  /** Chosen from the whole book, waiting for a yes because it already has a place. */
  asked: CatalogPoint | null;
  busy: boolean;
  onChoose: (point: CatalogPoint) => void;
  onKeepOld: (point: CatalogPoint) => void;
  onOther: () => void;
  onNew: () => void;
  onSkip: () => void;
}

const SHOWN = 8;
const far = (metres: number) => (metres < 1_000 ? `${metres} m` : `${(metres / 1_000).toFixed(1).replace('.', ',')} km`);

/** A code nobody has used before: whose place is it? Answered once, then known for good. */
export function UnknownPlace({ catalog, location, tripId, asked, busy, onChoose, onKeepOld, onOther, onNew, onSkip }: UnknownPlaceProps) {
  const [all, setAll] = useState(false);
  if (asked?.location) {
    return (
      <>
        <h1>Đổi tọa độ của {asked.name}?</h1>
        <p className="mut">Khách này đã có tọa độ, cách vị trí trên tờ vừa quét {far(distanceM(asked.location, location))}.</p>
        <Button disabled={busy} onClick={() => onChoose(asked)}>
          Đổi sang vị trí vừa quét
        </Button>
        <Button variant="outline" disabled={busy} onClick={() => onKeepOld(asked)}>
          Giữ tọa độ cũ
        </Button>
      </>
    );
  }
  const open = new Map<string, string[]>();
  for (const { pointId, status, code, trip } of catalog.invoices) {
    if (status === 'waiting' || (status === 'in_trip' && trip?.id === tripId)) open.set(pointId, [...(open.get(pointId) ?? []), code]);
  }
  const missing = catalog.points.filter((point) => !point.location && open.has(point.id));
  return (
    <>
      <div>
        <h1>Vị trí này của khách nào?</h1>
        <p className="mut" style={{ marginTop: 6 }}>
          <span className="num">{formatCoordinates(location)}</span> chưa có trong sổ khách. Chọn một lần, lần sau quét là ra.
        </p>
      </div>
      {missing.length > 0 && (
        <div className="picks">
          <p className="s mut">Hóa đơn đang thiếu tọa độ</p>
          {missing.slice(0, all ? undefined : SHOWN).map((point) => (
            <button key={point.id} type="button" className="pick" style={{ padding: 8 }} disabled={busy} onClick={() => onChoose(point)}>
              <CustomerPhoto customerId={point.customerId} photo={point.photo} />
              <span className="g">
                <h3>{point.name}</h3>
                <span className="s mut num ln">{open.get(point.id)!.join(', ')}</span>
                {!point.isDefault && <span className="s mut ln">{point.address}</span>}
              </span>
            </button>
          ))}
          {!all && missing.length > SHOWN && (
            <button type="button" className="lk" onClick={() => setAll(true)}>
              Xem thêm {missing.length - SHOWN} khách
            </button>
          )}
        </div>
      )}
      <div className="row sp">
        <button type="button" className="lk" onClick={onOther}>
          <Icon name="find" />
          Khách khác
        </button>
        <button type="button" className="lk" onClick={onNew}>
          <Icon name="plus" />
          Khách mới
        </button>
      </div>
      <Button variant="text" style={{ minHeight: 48 }} onClick={onSkip}>
        Bỏ qua, quét tờ khác
      </Button>
    </>
  );
}
