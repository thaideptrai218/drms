'use client';

import { formatDate, MAX_STOPS, type TripDetail, tripDetailSchema, type TripInvoice, vietnamDate } from '@drms/shared';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { CustomerPhoto } from '@/components/customers/customer-photo';
import { ResultLine } from '@/components/history/result-line';
import { ASK } from '@/components/route-editor/route-screen';
import { Refused } from '@/components/trips/refused';
import { TripTag } from '@/components/trips/trip-tag';
import { Button, ButtonLink } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { LoadState } from '@/components/ui/load-state';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { apiSend, errorMessage } from '@/lib/api-client';
import { formatTripDay } from '@/lib/format-trip-day';
import { useSession } from '@/lib/session';
import { useToast } from '@/lib/toast';
import { useResource } from '@/lib/use-resource';
import { useMovesOf } from '@/lib/use-trip-moves';

export default function TripPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, retry, refresh } = useResource(`/trips/${id}`, tripDetailSchema);
  const { answered } = useMovesOf(id);
  const known = useRef(answered);
  useEffect(() => {
    // Papers sent from the scanner may arrive after this screen was opened.
    if (known.current !== answered) refresh();
    known.current = answered;
  }, [answered, refresh]);
  if (!data) return <LoadState title="Chuyến" back="/chuyen" error={error} retry={retry} />;
  return <Trip trip={data} refresh={refresh} />;
}

function Trip({ trip, refresh }: { trip: TripDetail; refresh: () => void }) {
  const { id, name, items, stops, canEdit, canAdd, takenOut, status, assignee, route } = trip;
  const { me } = useSession();
  const toast = useToast();
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const { queue, waiting, problems: refused } = useMovesOf(id);
  const today = vietnamDate(new Date());
  const late = trip.date < today && (status === 'draft' || status === 'ready');
  const missing = [...new Map(items.filter((item) => !item.location).map((item) => [item.pointId, item])).values()];

  async function attempt(work: () => Promise<void>) {
    setBusy(true);
    setProblems([]);
    try {
      await work();
      refresh();
    } catch (error) {
      setProblems([errorMessage(error)]);
    } finally {
      setBusy(false);
    }
  }
  const remove = (item: TripInvoice) =>
    attempt(async () => {
      await apiSend('POST', `/trips/${id}/invoices/remove`, { ids: [item.id] });
      const here = { id, name, holder: assignee.name, status: 'draft' as const, canTake: true };
      toast(`Đã bỏ ${item.code}`, () => void queue.add(id, [{ id: item.id, code: item.code, from: null, to: here }]));
    });

  return (
    <>
      <ScreenHeader
        title={name}
        subtitle={
          <span className="num">
            {items.length} hóa đơn, {stops} điểm{assignee.id !== me.id && `, ${assignee.name}`}
          </span>
        }
        back="/chuyen"
        action={
          canEdit && (
            <Link className="ib" href={`/chuyen/${id}/sua`} aria-label="Sửa tên, ngày hoặc hủy chuyến" style={{ margin: '-6px -12px -6px 0' }}>
              <Icon name="pen" />
            </Link>
          )
        }
      />
      <div className="pad" style={{ display: 'grid', gap: 12, paddingBottom: 14 }}>
        <div>
          <div className="row sp">
            <TripTag status={status} empty={!items.length} />
            <span className="s mut num">
              {trip.settled !== null
                ? `Xong ${trip.settled} trên ${items.length}`
                : status === 'done'
                  ? `Đã giao ${items.filter(({ result }) => result?.outcome === 'delivered').length} trên ${items.length}`
                  : formatTripDay(trip.date, today)}
            </span>
          </div>
          {trip.settled !== null && <progress className="bar" max={items.length} value={trip.settled} aria-label="Số đơn đã xử lý" />}
        </div>
        {canAdd && (
          <div className="row">
            <ButtonLink variant="outline" href={`/chuyen/${id}/quet`} style={{ padding: '0 10px' }}>
              <Icon name="scan" />
              Quét
            </ButtonLink>
            <ButtonLink variant="outline" href={`/chuyen/${id}/chon`} style={{ padding: '0 10px' }}>
              <Icon name="list" />
              Chọn
            </ButtonLink>
          </div>
        )}
        {waiting > 0 && <Notice icon="wait">{waiting} tờ đang chờ mạng. Giữ app mở, có mạng app tự gửi.</Notice>}
        {refused.length > 0 && <Refused texts={refused} onSeen={() => queue.dismiss(id)} />}
        {problems.length > 0 && (
          <div role="alert">
            <Notice icon="warn">
              {problems.map((text) => (
                <span key={text} className="ln">
                  {text}
                </span>
              ))}
            </Notice>
          </div>
        )}
        {late && canEdit && (
          <Notice icon="warn">
            Chuyến này quá ngày giao {formatDate(trip.date, today)}.{' '}
            <Link className="lk" href={`/chuyen/${id}/sua`}>
              Đổi ngày hoặc hủy
            </Link>
          </Notice>
        )}
        {takenOut.length > 0 && (
          <Notice icon="warn">
            {takenOut.map(({ code, by, to }) => (
              <span key={code} className="ln">
                {by} đã lấy {code} {to ? `sang chuyến ${to}` : 'ra khỏi chuyến'}.
              </span>
            ))}
            {assignee.id === me.id && (
              <button type="button" className="lk" disabled={busy} onClick={() => attempt(() => apiSend('POST', `/trips/${id}/seen`))}>
                Đã xem
              </button>
            )}
          </Notice>
        )}
        {route?.stale && canEdit && items.length > 0 && <Notice icon="warn">Đường đi đã cũ vì chuyến có thay đổi. Xếp lại trước khi đi.</Notice>}
        {canEdit && items.length > 0 && !trip.depot?.location && (
          <Notice icon="warn">
            {me.role === 'admin' ? (
              <>
                Chưa có vị trí kho nên chưa xếp được đường.{' '}
                <Link className="lk" href="/cai-dat/kho">
                  Thêm vị trí kho
                </Link>
              </>
            ) : (
              'Chưa có vị trí kho nên chưa xếp được đường. Nhờ quản trị thêm trong Cài đặt, Kho.'
            )}
          </Notice>
        )}
        {missing.length > 0 && canEdit && (
          <Notice icon="warn">
            {missing[0]!.name}
            {missing.length > 1 && ` và ${missing.length - 1} khách nữa`} chưa có tọa độ. Quét QR trên hóa đơn, hoặc{' '}
            <Link className="lk" href={`/khach/${missing[0]!.customerId}`}>
              mở khách để thêm
            </Link>
          </Notice>
        )}
      </div>
      <div className="scroll list">
        {items.map((item) => (
          <div key={item.id} className="tr">
            <Link className="row g" style={{ gap: 14 }} href={`/hoa-don/${item.id}`}>
              <CustomerPhoto customerId={item.customerId} photo={item.photo} />
              <span className="g">
                <h3>{item.name}</h3>
                <span className="s mut num ln">{[item.code, item.region].filter(Boolean).join(', ')}</span>
                {!item.location && <span className="s w ln">Chưa có tọa độ</span>}
                {item.result && <ResultLine result={item.result} />}
                {item.needsReview && <b className="s w ln">Cần đối chiếu</b>}
              </span>
            </Link>
            {me.role === 'admin' && (status === 'running' || status === 'done') && (
              <Link className="ib mut" href={`/chuyen/${id}/ket-qua/${item.id}`} aria-label={`Ghi hộ hoặc sửa kết quả ${item.code}`}>
                <Icon name="pen" />
              </Link>
            )}
            {canEdit && (
              <button type="button" className="ib mut" disabled={busy} aria-label={`Bỏ ${item.code} khỏi chuyến`} onClick={() => remove(item)}>
                <Icon name="x" />
              </button>
            )}
          </div>
        ))}
        {items.length > 0 && status !== 'cancelled' && (
          <Link className="lk" style={{ margin: '8px 20px' }} href={`/chuyen/${id}/in`}>
            <Icon name="file" />
            Bản in dự phòng
          </Link>
        )}
        {!items.length && (
          <p className="pad mut" style={{ paddingTop: 24 }}>
            {canEdit ? 'Quét từng tờ hóa đơn, hoặc chọn từ danh sách đã nhập.' : 'Chuyến này không còn hóa đơn nào.'}
          </p>
        )}
      </div>
      {status === 'running' && assignee.id === me.id && (
        <div className="dock">
          <DriveLink id={id}>Mở màn hình đi giao</DriveLink>
        </div>
      )}
      {canEdit && items.length > 0 && (
        <div className="dock">
          {stops > MAX_STOPS ? (
            <Button disabled>Quá {MAX_STOPS} điểm, chuyển bớt sang chuyến khác</Button>
          ) : missing.length > 0 ? (
            <Button disabled>Thêm đủ tọa độ để xếp đường</Button>
          ) : !trip.depot?.location ? (
            <Button disabled>Chưa có vị trí kho</Button>
          ) : route && !route.stale ? (
            <>
              {assignee.id === me.id && <DriveLink id={id}>Chuẩn bị đi giao</DriveLink>}
              <ButtonLink variant={assignee.id === me.id ? 'outline' : 'primary'} href={`/chuyen/${id}/duong`}>
                Xem lộ trình
              </ButtonLink>
            </>
          ) : (
            <ButtonLink href={`/chuyen/${id}/duong?${ASK}`}>
              {route ? 'Xếp lại đường đi' : 'Xếp đường đi'}, {stops} điểm
            </ButtonLink>
          )}
        </div>
      )}
    </>
  );
}

/** A page load and not a screen change: that page has a version of its own while a trip is on its way. */
const DriveLink = ({ id, children }: { id: string; children: string }) => (
  <a className="b go" href={`/tai-xe?chuyen=${id}`}>
    <Icon name="truck" />
    {children}
  </a>
);
