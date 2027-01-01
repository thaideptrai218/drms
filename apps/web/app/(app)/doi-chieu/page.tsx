'use client';

import { reviewsSchema } from '@drms/shared';
import { EventList } from '@/components/history/event-list';
import { ButtonLink } from '@/components/ui/button';
import { LoadState } from '@/components/ui/load-state';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { useSession } from '@/lib/session';
import { useResource } from '@/lib/use-resource';

/** Results that contradict each other. Both are kept until an admin says which one is true. */
export default function ReviewsPage() {
  const { me } = useSession();
  const { data, error, retry } = useResource('/reviews', reviewsSchema);
  if (!data) return <LoadState title="Cần đối chiếu" back="/chuyen" error={error} retry={retry} />;
  return (
    <>
      <ScreenHeader title="Cần đối chiếu" subtitle="Hỏi người giao hoặc khách rồi chọn kết quả đúng" back="/chuyen" />
      <div className="scroll pad stack">
        {!data.length && <Notice icon="ok">Không còn hóa đơn nào cần đối chiếu.</Notice>}
        {data.map(({ invoiceId, code, customer, trip, events }) => (
          <section key={invoiceId} style={{ display: 'grid', gap: 10 }}>
            <div>
              <h2>{customer}</h2>
              <p className="mut num">{code}</p>
            </div>
            <EventList events={events} />
            {me.role === 'admin' ? (
              <ButtonLink variant="outline" href={`/chuyen/${trip.id}/ket-qua/${invoiceId}`}>
                Chọn kết quả đúng
              </ButtonLink>
            ) : (
              <p className="s mut">Nhờ quản trị chọn kết quả đúng.</p>
            )}
          </section>
        ))}
      </div>
    </>
  );
}
