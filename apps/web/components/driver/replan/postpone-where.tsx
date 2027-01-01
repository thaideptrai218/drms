'use client';

import { addDays, type DriverStop, formatDate, tripName, vietnamDate } from '@drms/shared';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { apiSend } from '@/lib/api-client';
import { clockIn, formatKm, formatMinutes } from '@/lib/format-route';
import { idsOf, openInvoices, orderWith } from '@/lib/offline/driver-view';
import { NO_POSITION } from '@/lib/offline/position';
import { useToast } from '@/lib/toast';
import { takeBack } from '../confirm-sheet';
import { type Driving, messageOf } from '../use-driver';
import type { Prepared } from './postpone-screen';
import { savedBy } from './saved-by';
import { StartNotice } from './start-notice';
import { useReplan, useStart } from './use-replan';

interface PostponeWhereProps {
  driving: Driving;
  chosen: DriverStop[];
  /** The answer for exactly these stops, when there is one already. */
  ready: Prepared | null;
  onBack: () => void;
  onDone: () => void;
}

const WAIT = 'wait';
const NEW = 'new';

/** What leaving these stops saves, and where their invoices go. Works without a network except for a new trip. */
export function PostponeWhere({ driving, chosen, ready, onBack, onDone }: PostponeWhereProps) {
  const { view } = driving;
  const { remaining, results, ahead } = view;
  const toast = useToast();
  const today = vietnamDate(new Date());
  const tomorrow = addDays(today, 1);
  const regions = [...new Set(chosen.map(({ region }) => region).filter(Boolean))];
  const strange = (trip: (typeof ahead)[number]) => trip.regions.length > 0 && regions.some((region) => !trip.regions.includes(region));
  const [target, setTarget] = useState(() => ahead.find((trip) => trip.date > today && !strange(trip))?.id ?? WAIT);
  const [date, setDate] = useState(tomorrow);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  // Saving twice after an error must not make two trips.
  const newTrip = useRef(crypto.randomUUID());
  const where = useStart(driving);
  const skip = idsOf(chosen);
  const { answer } = useReplan(driving, ready ? undefined : where.start, { skip, keepFirst: false });
  const saved = answer && savedBy(answer, chosen.length);
  const chosenTrip = ahead.find(({ id }) => id === target);

  async function save() {
    if (!chosenTrip && date < tomorrow) return setProblem('Chọn ngày từ ngày mai.');
    setBusy(true);
    setProblem('');
    try {
      if (target === NEW) {
        await apiSend('POST', '/trips', { id: newTrip.current, name: tripName(date, regions, today), date, regionIds: [], vehicleId: null });
      }
      const moveTo = target === NEW ? newTrip.current : chosenTrip?.id;
      const day = chosenTrip?.date ?? date;
      const before = orderWith(view, idsOf(remaining));
      const left = idsOf(remaining).filter((id) => !skip.includes(id));
      const found = ready?.order ?? answer?.next.order ?? left;
      // A stop may have been finished on another phone meanwhile.
      const stay = found.length === left.length && found.every((id) => left.includes(id)) ? found : left;
      const exact = ready?.exact ?? answer?.exact ?? false;
      const events = await driving.record(
        chosen.flatMap((stop) => openInvoices(stop, results)).map(({ id }) => ({ invoiceId: id, outcome: 'postponed', reason: null, date: day, replaces: null, ...(moveTo && { moveTo }) })),
        NO_POSITION,
        { order: orderWith(view, [...skip, ...stay], exact ? 'google' : 'manual'), nudge: exact || stay.length < 2 ? null : 'sketch' },
      );
      toast(`Đã để ${chosen.length} điểm sang ${formatDate(day, today)}`, () => void takeBack(driving, events, { order: before, nudge: null }).catch((error) => toast(messageOf(error))));
      onDone();
    } catch (error) {
      setProblem(messageOf(error));
      setBusy(false);
    }
  }

  const option = (id: string, title: string, about: string, warning?: string) => (
    <button key={id} type="button" role="radio" aria-checked={target === id} className="pick" disabled={busy} onClick={() => setTarget(id)}>
      <u>
        <Icon name="ok" />
      </u>
      <span className="g">
        <h3>{title}</h3>
        <span className="s mut ln">{about}</span>
        {warning && <span className="s w ln">{warning}</span>}
      </span>
    </button>
  );

  return (
    <>
      <ScreenHeader title={`Để lại ${chosen.length} điểm`} subtitle={chosen.map(({ name }) => name).join(', ')} onBack={onBack} />
      <div className="scroll pad" style={{ paddingBottom: 20 }}>
        <section className="sheet" style={{ borderRadius: 16 }} aria-live="polite">
          {ready ? (
            <h2>Về kho khoảng {clockIn(ready.minutes)}</h2>
          ) : saved ? (
            <>
              <h2>Về sớm hơn khoảng {formatMinutes(saved.minutes)}</h2>
              <p className="num">Bớt {formatKm(saved.km, !answer.exact)}. Các điểm còn lại được xếp lại.</p>
              {!answer.exact && <p className="s w">Tạm tính theo đường chim bay. {answer.why}</p>}
            </>
          ) : where.start ? (
            <Notice icon="wait">Đang tính đường.</Notice>
          ) : (
            <StartNotice {...where} />
          )}
        </section>
        <h2 id="where" style={{ margin: '22px 0 10px' }}>
          Các điểm này đi khi nào?
        </h2>
        <div role="radiogroup" aria-labelledby="where" className="picks">
          {ahead.map((trip) =>
            option(trip.id, trip.name, `Chuyến ngày ${formatDate(trip.date, today)}`, strange(trip) ? `Chuyến này đi ${trip.regions.join(', ')}, khác khu với ${regions.join(', ')}` : undefined),
          )}
          {option(WAIT, 'Để ở Chờ giao', 'Gom với các đơn cùng khu cho chuyến sau')}
          {option(NEW, 'Tạo chuyến mới', 'Cần có mạng')}
          {!chosenTrip && (
            <label className="fld">
              <span>Ngày giao</span>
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
          {busy ? 'Đang lưu' : `Để lại ${chosen.length} điểm`}
        </Button>
      </div>
    </>
  );
}
