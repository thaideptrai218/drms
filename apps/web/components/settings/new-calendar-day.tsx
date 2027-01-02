'use client';

import { type CalendarDay, calendarDayInputSchema, calendarDaySchema, type Region, vietnamDate } from '@drms/shared';
import { useState } from 'react';
import { Field, FieldError } from '@/components/form/field';
import { Button } from '@/components/ui/button';
import { apiCall, errorMessage } from '@/lib/api-client';

/** Adds a day off or an extra day to the calendar. */
export function NewCalendarDay({ regions, onAdded }: { regions: Region[]; onAdded: () => void }) {
  const [kind, setKind] = useState<CalendarDay['kind']>('off');
  const [date, setDate] = useState('');
  const [regionId, setRegionId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  async function add() {
    const input = calendarDayInputSchema.safeParse({ kind, date, regionId, note });
    if (!input.success) return setProblem(input.error.issues[0]!.message);
    setBusy(true);
    setProblem('');
    try {
      await apiCall('/calendar', calendarDaySchema, { method: 'POST', body: input.data });
      setDate('');
      setNote('');
      onAdded();
    } catch (error) {
      setProblem(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  const chip = (label: string, on: boolean, choose: () => void) => (
    <button key={label} type="button" className="chip" aria-pressed={on} onClick={choose}>
      {label}
    </button>
  );
  return (
    <section style={{ display: 'grid', gap: 12 }}>
      <h2>Thêm ngày riêng</h2>
      <div className="chips" role="group" aria-label="Loại ngày">
        {chip('Nghỉ giao', kind === 'off', () => setKind('off'))}
        {chip('Giao thêm', kind === 'extra', () => setKind('extra'))}
      </div>
      <label className="fld">
        <span>Ngày</span>
        <input type="date" min={vietnamDate(new Date())} value={date} onChange={(event) => setDate(event.target.value)} />
      </label>
      <div className="chips" role="group" aria-label="Khu vực">
        {kind === 'off' && chip('Cả kho', regionId === null, () => setRegionId(null))}
        {regions.map(({ id, name }) => chip(name, regionId === id, () => setRegionId(id)))}
      </div>
      <Field label="Ghi chú (không bắt buộc)" value={note} onValue={setNote} autoComplete="off" />
      {problem && <FieldError>{problem}</FieldError>}
      <Button variant="outline" disabled={busy} onClick={add}>
        {busy ? 'Đang lưu' : 'Thêm vào lịch'}
      </Button>
    </section>
  );
}
