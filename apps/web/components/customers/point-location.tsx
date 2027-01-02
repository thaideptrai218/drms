'use client';

import { checkCoordinates, type DeliveryPoint, distanceM } from '@drms/shared';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';

/** A delivery this far from the depot is more likely a wrong pin. */
const FAR_M = 150_000;

const distance = (metres: number) => (metres < 1_000 ? `${Math.round(metres / 10) * 10} m` : `${(metres / 1_000).toFixed(1).replace('.', ',')} km`);
const mapUrl = ({ lat, lng }: { lat: number; lng: number }) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

interface PointLocationProps {
  customerId: string;
  point: DeliveryPoint;
  /** Answers which of two places is right. */
  onChoose: (kind: 'keep-current' | 'use-link') => void;
  busy: boolean;
}

/** Where to deliver: the saved place, a way to set it, and the choice when KiotViet disagrees. */
export function PointLocation({ customerId, point, onChoose, busy }: PointLocationProps) {
  const { location, linkLocation, linkState, fromDepotM } = point;
  const edit = `/khach/${customerId}/toa-do/${point.id}`;
  if (linkState === 'conflict' && location && linkLocation) {
    return (
      <div className="tip" style={{ display: 'grid', gap: 10 }}>
        <span>Link mới trong KiotViet chỉ chỗ khác, cách {distance(distanceM(location, linkLocation))}. Chỗ nào đúng?</span>
        <span className="row" style={{ flexWrap: 'wrap' }}>
          <a className="lk" href={mapUrl(location)} target="_blank" rel="noreferrer">Xem chỗ đang lưu</a>
          <a className="lk" href={mapUrl(linkLocation)} target="_blank" rel="noreferrer">Xem chỗ mới</a>
        </span>
        <span className="pair">
          <Button variant="outline" disabled={busy} onClick={() => onChoose('keep-current')}>Giữ chỗ cũ</Button>
          <Button variant="outline" disabled={busy} onClick={() => onChoose('use-link')}>Lấy chỗ mới</Button>
        </span>
      </div>
    );
  }
  if (!location) {
    return (
      <Link className="shot" href={edit}>
        <Icon name="pin" />
        <span>
          <b className="ln">Thêm tọa độ</b>
          <span className="s mut ln">
            {linkState === 'failed' ? 'Link trong KiotViet không mở được. Dán link khác, tọa độ' : 'Dán link, tọa độ'}, hoặc lấy chỗ đang đứng
          </span>
        </span>
      </Link>
    );
  }
  const odd = checkCoordinates(location);
  return (
    <div>
      {odd !== 'ok' && (
        <Notice icon="warn">
          {odd === 'swapped' ? 'Hai số tọa độ có vẻ bị đảo.' : 'Tọa độ này nằm ngoài Việt Nam.'} Bấm Đổi tọa độ để sửa.
        </Notice>
      )}
      {odd === 'ok' && fromDepotM !== null && fromDepotM > FAR_M && (
        <Notice icon="warn">Cách kho {distance(fromDepotM)} theo đường chim bay. Xem lại tọa độ có đúng không.</Notice>
      )}
      <div className="row" style={{ flexWrap: 'wrap', columnGap: 20 }}>
        <a className="lk" href={mapUrl(location)} target="_blank" rel="noreferrer">
          <Icon name="pin" />
          Xem bản đồ
        </a>
        <Link className="lk" href={edit}>
          <Icon name="pen" />
          Đổi tọa độ
        </Link>
      </div>
    </div>
  );
}
