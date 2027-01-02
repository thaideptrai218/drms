'use client';

import { reviewsSchema, tripListSchema, type TripSummary, vietnamDate } from '@drms/shared';
import Link from 'next/link';
import { TabBar } from '@/components/tab-bar';
import { TripTag } from '@/components/trips/trip-tag';
import { UsageNotice } from '@/components/trips/usage-notice';
import { ButtonLink } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { formatTripDay } from '@/lib/format-trip-day';
import { useSession } from '@/lib/session';
import { useResource } from '@/lib/use-resource';

const longDay = new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });

export default function TripsPage() {
  const { me } = useSession();
  const { data, error, retry } = useResource('/trips', tripListSchema);
  const today = vietnamDate(new Date());
  const card = (trip: TripSummary) => <TripCard key={trip.id} trip={trip} mine={trip.assignee.id === me.id} today={today} />;
  return (
    <>
      <ScreenHeader
        title="Chuyến giao hàng"
        over={longDay.format(new Date())}
        action={
          <Link className="ib" href="/cai-dat" aria-label="Cài đặt" style={{ margin: '-6px -12px -6px 0' }}>
            <Icon name="gear" />
          </Link>
        }
      />
      <div className="scroll pad cards" aria-busy={!data && !error}>
        {error && (
          <Notice icon="warn">
            {error}{' '}
            <button type="button" className="lk" onClick={retry}>
              Thử lại
            </button>
          </Notice>
        )}
        {me.role !== 'driver' && <ReviewsLink />}
        {me.role !== 'driver' && <UsageNotice />}
        {data?.open.map(card)}
        {data && !data.open.length && <p className="mut">Chưa có chuyến nào đang soạn. Bấm Tạo chuyến để bắt đầu.</p>}
        {data && data.closed.length > 0 && (
          <div className="row sp" style={{ marginTop: 14 }}>
            <h2>Đã xong</h2>
            <Link className="lk" href="/bao-cao">
              Báo cáo
              <Icon name="next" />
            </Link>
          </div>
        )}
        {data?.closed.map(card)}
      </div>
      <div className="dock">
        <ButtonLink href="/chuyen/tao">
          <Icon name="plus" />
          Tạo chuyến
        </ButtonLink>
      </div>
      <TabBar />
    </>
  );
}

const ReviewsLink = () => {
  const { data } = useResource('/reviews', reviewsSchema);
  if (!data?.length) return null;
  return (
    <Link className="warnbar" style={{ borderRadius: 12 }} href="/doi-chieu">
      <Icon name="warn" />
      <span className="g">{data.length} hóa đơn cần đối chiếu</span>
      <Icon name="next" />
    </Link>
  );
};

function TripCard({ trip, mine, today }: { trip: TripSummary; mine: boolean; today: string }) {
  const { id, name, status, invoices, stops, settled, assignee, date } = trip;
  const late = date < today && (status === 'draft' || status === 'ready');
  const Card = mine && status === 'running' ? 'a' : Link;
  return (
    <Card className="tcard" href={Card === 'a' ? '/tai-xe' : `/chuyen/${id}`}>
      <span className="g">
        <h2>{name}</h2>
        <span className="s mut num">{[!mine && assignee.name, status !== 'cancelled' && invoices > 0 && `${invoices} hóa đơn, ${stops} điểm`].filter(Boolean).join(', ')}</span>
        {settled !== null && <progress className="bar" max={invoices} value={settled} aria-label="Số đơn đã xử lý" />}
        <span className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
          <TripTag status={status} empty={!invoices} />
          <span className="s mut num">{settled !== null ? `Xong ${settled} trên ${invoices}` : formatTripDay(date, today)}</span>
        </span>
        {status === 'running' && date < today && <b className="w">Chuyến cũ chưa kết thúc.</b>}
        {late && <b className="w">Quá ngày giao. Đổi ngày hoặc hủy chuyến.</b>}
      </span>
      <Icon name="next" />
    </Card>
  );
}
