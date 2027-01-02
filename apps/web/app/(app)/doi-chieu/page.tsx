'use client';

import { type Review, reviewsSchema } from '@drms/shared';
import { useState } from 'react';
import { EventList } from '@/components/history/event-list';
import { ButtonLink } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { useSession } from '@/lib/session';
import { useResource } from '@/lib/use-resource';

const STATES = { open: 'Cần xử lý', settled: 'Đã xử lý' } as const;
type State = keyof typeof STATES;
const KINDS = { conflict: 'Trái nhau', late: 'Gửi muộn' } as const;
type Kind = keyof typeof KINDS;

/** Results that contradict each other. Both are kept until an admin says which one is true. */
export default function ReviewsPage() {
  const [state, setState] = useState<State>('open');
  const [kind, setKind] = useState<Kind | null>(null);
  return (
    <>
      <ScreenHeader title="Cần đối chiếu" subtitle="Hỏi người giao hoặc khách rồi chọn kết quả đúng" back="/chuyen" />
      <div className="scroll pad stack">
        <div className="seg" role="group" aria-label="Đã xử lý hay chưa">
          {(Object.keys(STATES) as State[]).map((each) => (
            <button key={each} type="button" aria-pressed={state === each} onClick={() => setState(each)}>
              {STATES[each]}
            </button>
          ))}
        </div>
        <div className="chips" role="group" aria-label="Lọc theo loại">
          {(Object.keys(KINDS) as Kind[]).map((each) => (
            <button key={each} type="button" className="chip" aria-pressed={kind === each} onClick={() => setKind(kind === each ? null : each)}>
              {KINDS[each]}
            </button>
          ))}
        </div>
        <Reviews key={state} state={state} kind={kind} />
      </div>
    </>
  );
}

function Reviews({ state, kind }: { state: State; kind: Kind | null }) {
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
  const shown = data.filter(({ events }) => !kind || events.some(({ verdict }) => verdict === kind));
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
