'use client';

import { addDays, FAIL_REASON, FAIL_REASONS, type FailReason, historySchema, officeResultSchema, tripDetailSchema, vietnamDate } from '@drms/shared';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Field } from '@/components/form/field';
import { EventList } from '@/components/history/event-list';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { LoadState } from '@/components/ui/load-state';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { apiSend, errorMessage } from '@/lib/api-client';
import { useSession } from '@/lib/session';
import { useToast } from '@/lib/toast';
import { useResource } from '@/lib/use-resource';

const OUTCOME = { delivered: 'Đã giao', failed: 'Không giao được, mang về kho', rescheduled: 'Hẹn ngày khác' } as const;
type Outcome = keyof typeof OUTCOME;

/** An admin says what really happened. Adds to the history and never replaces it. */
export default function OfficeResultPage() {
  const { id, invoiceId } = useParams<{ id: string; invoiceId: string }>();
  const { me } = useSession();
  const trip = useResource(`/trips/${id}`, tripDetailSchema);
  const history = useResource(`/invoices/${invoiceId}/history`, historySchema);
  const back = `/chuyen/${id}`;
  const error = me.role === 'admin' ? (trip.error ?? history.error) : 'Chỉ quản trị ghi hộ hoặc sửa kết quả được.';
  const retry = () => {
    trip.retry();
    history.retry();
  };
  if (!trip.data || !history.data || error) return <LoadState title="Kết quả giao" back={back} error={error} retry={retry} />;
  const item = trip.data.items.find((each) => each.id === invoiceId);
  return (
    <>
      <ScreenHeader title="Kết quả giao" subtitle={item ? `${item.code}, ${item.name}` : trip.data.name} back={back} />
      <ResultForm tripId={id} invoiceId={invoiceId} history={history.data.length > 0 && <EventList events={history.data} />} />
    </>
  );
}

function ResultForm({ tripId, invoiceId, history }: { tripId: string; invoiceId: string; history: React.ReactNode }) {
  const router = useRouter();
  const toast = useToast();
  const tomorrow = addDays(vietnamDate(new Date()), 1);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [reason, setReason] = useState<FailReason | null>(null);
  const [date, setDate] = useState(tomorrow);
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  async function save() {
    if (!outcome) return setProblem('Chọn kết quả đúng.');
    const input = officeResultSchema.safeParse({ invoiceId, outcome, why, reason: outcome === 'delivered' ? null : reason, date: outcome === 'rescheduled' ? date : null });
    if (!input.success) return setProblem(input.error.issues[0]!.message);
    setBusy(true);
    setProblem('');
    try {
      await apiSend('POST', `/trips/${tripId}/results`, input.data);
      toast('Đã lưu kết quả');
      router.back();
    } catch (error) {
      setProblem(errorMessage(error));
      setBusy(false);
    }
  }
  return (
    <>
      <div className="scroll pad stack">
        {history}
        <div role="radiogroup" aria-label="Kết quả đúng" className="picks">
          {(Object.keys(OUTCOME) as Outcome[]).map((value) => (
            <button key={value} type="button" role="radio" aria-checked={outcome === value} className="pick" onClick={() => setOutcome(value)}>
              <u>
                <Icon name="ok" />
              </u>
              <h3>{OUTCOME[value]}</h3>
            </button>
          ))}
        </div>
        {outcome && outcome !== 'delivered' && (
          <div className="chips" role="group" aria-label="Vì sao không giao được">
            {FAIL_REASONS.map((value) => (
              <button key={value} type="button" aria-pressed={reason === value} className="chip" onClick={() => setReason(value)}>
                {FAIL_REASON[value]}
              </button>
            ))}
          </div>
        )}
        {outcome === 'rescheduled' && (
          <label className="fld">
            <span>Ngày hẹn</span>
            <input type="date" min={tomorrow} value={date} onChange={(event) => setDate(event.target.value || tomorrow)} />
          </label>
        )}
        <Field label="Vì sao ghi hộ hoặc sửa" value={why} onValue={setWhy} autoComplete="off" />
      </div>
      <div className="dock">
        {problem && (
          <div role="alert">
            <Notice icon="warn">{problem}</Notice>
          </div>
        )}
        <Button disabled={busy} onClick={save}>
          {busy ? 'Đang lưu' : 'Lưu kết quả'}
        </Button>
      </div>
    </>
  );
}
