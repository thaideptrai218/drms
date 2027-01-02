'use client';

import { type Review, reviewsSchema } from '@drms/shared';
import { useState } from 'react';
import { EventList } from '@/components/history/event-list';
import { ButtonLink } from '@/components/ui/button';
import { AppliedFilters, FilterButton, type FilterGroups } from '@/components/ui/filter';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { useSession } from '@/lib/session';
import { useResource } from '@/lib/use-resource';

type State = 'open' | 'settled';
type Kind = 'all' | 'conflict' | 'late';
const DEFAULTS: { state: State; kind: Kind } = { state: 'open', kind: 'all' };
const GROUPS: FilterGroups<typeof DEFAULTS> = {
  state: {
    label: 'Trạng thái',
    options: [
      { value: 'open', label: 'Cần xử lý' },
      { value: 'settled', label: 'Đã xử lý' },
    ],
  },
  kind: {
    label: 'Loại',
    options: [
      { value: 'all', label: 'Tất cả' },
      { value: 'conflict', label: 'Trái nhau' },
      { value: 'late', label: 'Gửi muộn' },
    ],
  },
};

/** Results that contradict each other. Both are kept until an admin says which one is true. */
export default function ReviewsPage() {
  const [values, setValues] = useState(DEFAULTS);
  const filter = { groups: GROUPS, values, defaults: DEFAULTS, onApply: setValues };
  return (
    <>
      <ScreenHeader title="Cần đối chiếu" subtitle="Hỏi người giao hoặc khách rồi chọn kết quả đúng" back="/chuyen" action={<FilterButton {...filter} />} />
      <div className="scroll pad stack">
        <AppliedFilters {...filter} />
        <Reviews key={values.state} {...values} />
      </div>
    </>
  );
}

function Reviews({ state, kind }: { state: State; kind: Kind }) {
  const { data, error, retry } = useResource(`/reviews?state=${state}`, reviewsSchema);
  if (error && !data) {
    return (
      <Notice icon="warn">
        {error}{' '}
        <button type="button" className="lk" onClick={retry}>
          Thử lại
        </button>
      </Notice>
    );
  }
  if (!data) return null;
  const shown = data.filter(({ events }) => kind === 'all' || events.some(({ verdict }) => verdict === kind));
  if (shown.length) return shown.map((review) => <ReviewCard key={review.invoiceId} review={review} />);
  if (data.length) return <p className="mut">Không có hóa đơn nào thuộc loại này.</p>;
  return state === 'open' ? <Notice icon="ok">Không còn hóa đơn nào cần đối chiếu.</Notice> : <p className="mut">Chưa có hóa đơn nào từng phải đối chiếu.</p>;
}

function ReviewCard({ review: { invoiceId, code, customer, trip, events, settled } }: { review: Review }) {
  const { me } = useSession();
  return (
    <section style={{ display: 'grid', gap: 10 }}>
      <div>
        <h2>{customer}</h2>
        <p className="mut num">{code}</p>
      </div>
      <EventList events={events} />
      {me.role === 'admin' ? (
        <ButtonLink variant="outline" href={`/chuyen/${trip.id}/ket-qua/${invoiceId}`}>
          {settled ? 'Sửa lại kết quả' : 'Chọn kết quả đúng'}
        </ButtonLink>
      ) : (
        !settled && <p className="s mut">Nhờ quản trị chọn kết quả đúng.</p>
      )}
    </section>
  );
}
