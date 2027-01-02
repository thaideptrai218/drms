'use client';

import { addDays, type DriverStop, formatDate, tripName, vietnamDate } from '@drms/shared';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { KmStone } from '@/components/ui/km-stone';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { apiSend } from '@/lib/api-client';
import { openInvoices } from '@/lib/offline/driver-view';
import { NO_POSITION } from '@/lib/offline/position';
import { FinishScreen } from './finish-screen';
import { type Driving, messageOf } from './use-driver';
import { showInstead } from './use-part';

const NEW = 'new';
const WAIT = 'wait';
const NO_NETWORK = 'Chưa có mạng nên chưa kết thúc được. Kết quả đã lưu trên máy, có mạng thì bấm lại.';

/** Ends the trip with stops left. What was delivered stays delivered; the rest goes into another trip. */
export function EarlyFinishScreen({ driving }: { driving: Driving }) {
  const { view } = driving;
  const { remaining, results, count, ahead, numberOf } = view;
  const today = vietnamDate(new Date());
  const tomorrow = addDays(today, 1);
  const [target, setTarget] = useState(NEW);
  const [date, setDate] = useState(tomorrow);
  /** The stops as they were when the button was pressed: a moment later none is left. */
  const [leaving, setLeaving] = useState<DriverStop[] | null>(null);
  const [problem, setProblem] = useState('');
  // Pressing twice after an error must not make two trips.
  const newTrip = useRef(crypto.randomUUID());
  const made = useRef(false);

  const stops = leaving ?? remaining;
  // The stops were moved but the trip did not end, so only its end is left to do.
  if (!stops.length) return <FinishScreen driving={driving} />;
  const open = remaining.flatMap((stop) => openInvoices(stop, results)).map(({ id }) => id);
  const chosen = ahead.find(({ id }) => id === target);

  async function finish() {
    setLeaving(remaining);
    setProblem('');
    try {
      // Who goes first no longer matters, and an open question about it would hold up the rest.
      if (view.clash) await driving.reorder(null);
      // First, because without a network nothing of this can be done.
      if (!(await driving.flush())) throw new Error(NO_NETWORK);
      if (target !== WAIT) {
        if (target === NEW && !made.current) {
          const regions = [...new Set(remaining.map(({ region }) => region).filter(Boolean))];
          await apiSend('POST', '/trips', { id: newTrip.current, name: tripName(date, regions, today), date, regionIds: [], vehicleId: null });
          made.current = true;
        }
        const move = { outcome: 'postponed', reason: null, date: chosen?.date ?? date, replaces: null, moveTo: chosen?.id ?? newTrip.current } as const;
        await driving.record(open.map((invoiceId) => ({ invoiceId, ...move })), NO_POSITION, { nudge: null });
        if (!(await driving.flush())) throw new Error(NO_NETWORK);
      }
      await driving.complete(target === WAIT ? open : []);
    } catch (error) {
      setProblem(messageOf(error));
      setLeaving(null);
      driving.sync();
    }
  }

  const option = (id: string, title: string, about: string) => (
    <button key={id} type="button" role="radio" aria-checked={target === id} className="pick" disabled={leaving !== null} onClick={() => setTarget(id)}>
      <u>
        <Icon name="ok" />
      </u>
      <span className="g">
        <h3>{title}</h3>
        <span className="s mut ln">{about}</span>
      </span>
    </button>
  );

  return (
    <>
      <ScreenHeader title="Hoàn thành chuyến sớm" over={`Đã giao ${count.delivered} trên ${count.total} đơn`} onBack={() => showInstead('ca-tuyen')} />
      <div className="scroll pad" style={{ paddingBottom: 20 }}>
        <h2 id="where" style={{ margin: '6px 0 10px' }}>
          {stops.length} điểm chưa giao chuyển đi đâu?
        </h2>
        <div role="radiogroup" aria-labelledby="where" className="picks">
          {option(NEW, 'Tạo chuyến mới', `Gồm ${stops.length} điểm này`)}
          {target === NEW && (
            <label className="fld">
              <span>Ngày đi chuyến mới</span>
              <input type="date" min={today} value={date} disabled={leaving !== null} onChange={(event) => setDate(event.target.value || tomorrow)} />
            </label>
          )}
          {ahead.map((trip) => option(trip.id, trip.name, `Chuyến ngày ${formatDate(trip.date, today)}`))}
          {option(WAIT, 'Để ở Chờ giao', 'Xếp vào chuyến sau')}
        </div>
        <h2 style={{ margin: '24px 0 10px' }}>Các điểm chưa giao</h2>
        <div className="list" style={{ borderRadius: 16 }}>
          {stops.map((stop) => (
            <div key={stop.pointId} className="tr">
              <KmStone>{numberOf(stop)}</KmStone>
              <span className="g">
                <h3>{stop.name}</h3>
                <span className="s mut num ln">{stop.invoices.map(({ code }) => code).join(', ')}</span>
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className="dock">
        {problem && (
          <div role="alert">
            <Notice icon="warn">{problem}</Notice>
          </div>
        )}
        <Button disabled={leaving !== null} onClick={finish}>
          {leaving ? 'Đang hoàn thành' : 'Hoàn thành chuyến'}
        </Button>
      </div>
    </>
  );
}
