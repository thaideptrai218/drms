'use client';

import { formatCoordinates, formatDate, formatPhone, tripDetailSchema, type TripInvoice, vietnamDate } from '@drms/shared';
import { useParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { LoadState } from '@/components/ui/load-state';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { formatPlace } from '@/lib/format-place';
import { useResource } from '@/lib/use-resource';

/** On paper, for when the phone is lost or empty. There is room to write down what happened. */
export default function PrintTripPage() {
  const { id } = useParams<{ id: string }>();
  const { data: trip, error, retry } = useResource(`/trips/${id}`, tripDetailSchema);
  const back = `/chuyen/${id}`;
  if (!trip) return <LoadState title="Bản in" back={back} error={error} retry={retry} />;
  const stops = new Map<string, TripInvoice[]>();
  for (const item of trip.items) stops.set(item.pointId, [...(stops.get(item.pointId) ?? []), item]);
  return (
    <>
      <div className="noprint">
        <ScreenHeader title="Bản in dự phòng" subtitle="Mang theo phòng khi điện thoại hỏng" back={back} />
        {(!trip.route || trip.route.stale) && (
          <div className="pad" style={{ paddingBottom: 12 }}>
            <Notice icon="warn">Chuyến chưa xếp đường, nên thứ tự dưới đây chưa phải thứ tự đi.</Notice>
          </div>
        )}
      </div>
      <div className="scroll paper">
        <h1>{trip.name}</h1>
        <p>
          Ngày {formatDate(trip.date, vietnamDate(new Date()))}. Người giao: {trip.assignee.name}. {trip.items.length} hóa đơn, {stops.size} điểm.
        </p>
        <table>
          <thead>
            <tr>
              <th>Điểm</th>
              <th>Khách</th>
              <th>Hóa đơn</th>
              <th>Kết quả, giờ</th>
            </tr>
          </thead>
          <tbody>
            {[...stops.values()].map((items, i) => {
              const { pointId, name, phone, address, region, location, customerNote } = items[0]!;
              return (
                <tr key={pointId}>
                  <td className="num">{i + 1}</td>
                  <td>
                    <b>{name}</b>
                    <span className="ln">{[phone && formatPhone(phone), formatPlace(address, region)].filter(Boolean).join(', ')}</span>
                    {location && <span className="ln num">{formatCoordinates(location)}</span>}
                    {customerNote && <span className="ln">{customerNote}</span>}
                  </td>
                  <td className="num">
                    {items.map(({ id: invoice, code, note }) => (
                      <span key={invoice} className="ln">
                        <b className="c">{code}</b> {note}
                      </span>
                    ))}
                  </td>
                  <td />
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="dock noprint">
        <Button onClick={() => window.print()}>In danh sách</Button>
      </div>
    </>
  );
}
