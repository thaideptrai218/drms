'use client';

import { addDays, type DriverStop, FAIL_REASON, FAIL_REASONS, type FailReason, formatDate, vietnamDate } from '@drms/shared';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { openInvoices } from '@/lib/offline/driver-view';
import { positionNow } from '@/lib/offline/position';
import { useToast } from '@/lib/toast';
import { takeBack } from './confirm-sheet';
import { type Driving, messageOf } from './use-driver';
import { showInstead } from './use-part';

const NEXT = { retry_end: 'Giao lại cuối tuyến', rescheduled: 'Hẹn ngày khác', failed: 'Mang về kho' } as const;
type Next = keyof typeof NEXT;

/** Why it did not work, and what happens with the goods. */
export function FailedScreen({ driving, stop }: { driving: Driving; stop: DriverStop }) {
  const toast = useToast();
  const today = vietnamDate(new Date());
  const tomorrow = addDays(today, 1);
  const [reason, setReason] = useState<FailReason | null>(null);
  const [next, setNext] = useState<Next | null>(null);
  const [date, setDate] = useState(tomorrow);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const open = openInvoices(stop, driving.view.results);

  async function save() {
    if (!reason) return setProblem('Chọn vì sao không giao được.');
    if (!next) return setProblem('Chọn đơn này tính sao.');
    if (next === 'rescheduled' && date < tomorrow) return setProblem('Chọn ngày hẹn từ ngày mai.');
    setBusy(true);
    setProblem('');
    try {
      const position = await positionNow();
      const events = await driving.record(
        open.map(({ id }) => ({ invoiceId: id, outcome: next, reason, date: next === 'rescheduled' ? date : null, replaces: null })),
        position,
      );
      toast(`Đã lưu: ${NEXT[next].toLowerCase()}`, () => void takeBack(driving, events).catch((error) => toast(messageOf(error))));
      showInstead('');
    } catch (error) {
      setProblem(messageOf(error));
      setBusy(false);
    }
  }

  return (
    <>
      <ScreenHeader title="Không giao được" subtitle={`${stop.name}, ${open.map(({ code }) => code).join(', ')}`} onBack={() => showInstead('chi-tiet')} />
      <div className="scroll pad" style={{ paddingBottom: 20 }}>
        <h2 id="why" style={{ margin: '8px 0 10px' }}>
          Vì sao?
        </h2>
        <div role="radiogroup" aria-labelledby="why" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          {FAIL_REASONS.map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={reason === value}
              className="pick"
              style={{ padding: '10px 14px' }}
              onClick={() => {
                setReason(value);
                if (value === 'other_day') setNext('rescheduled');
              }}
            >
              <h3>{FAIL_REASON[value]}</h3>
            </button>
          ))}
        </div>
        <h2 id="then" style={{ margin: '26px 0 10px' }}>
          {open.length > 1 ? `${open.length} đơn này tính sao?` : 'Đơn này tính sao?'}
        </h2>
        <div role="radiogroup" aria-labelledby="then" className="picks">
          {(Object.keys(NEXT) as Next[]).map((value) => (
            <button key={value} type="button" role="radio" aria-checked={next === value} className="pick" onClick={() => setNext(value)}>
              <u>
                <Icon name="ok" />
              </u>
              <span>
                <h3>{NEXT[value]}</h3>
                {value === 'rescheduled' && next === value && <span className="num">{formatDate(date, today)}</span>}
              </span>
            </button>
          ))}
          {next === 'rescheduled' && (
            <label className="fld">
              <span>Ngày hẹn</span>
              <input type="date" min={tomorrow} value={date} onChange={(event) => setDate(event.target.value || tomorrow)} />
            </label>
          )}
        </div>
      </div>
      <div className="dock">
        {problem && (
          <div role="alert">
            <Notice icon="warn">{problem}</Notice>
          </div>
        )}
        <Button disabled={busy} onClick={save}>
          {busy ? 'Đang lưu' : 'Lưu, sang điểm tiếp theo'}
        </Button>
      </div>
    </>
  );
}
