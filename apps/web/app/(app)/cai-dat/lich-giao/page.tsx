'use client';

import { type CalendarDay, calendarDaySchema, formatDate, type Region, regionSchema, vietnamDate, WEEKDAYS } from '@drms/shared';
import Link from 'next/link';
import { useState } from 'react';
import { NewCalendarDay } from '@/components/settings/new-calendar-day';
import { Icon } from '@/components/ui/icon';
import { LoadState } from '@/components/ui/load-state';
import { ScreenHeader } from '@/components/ui/screen-header';
import { apiSend, errorMessage } from '@/lib/api-client';
import { useSession } from '@/lib/session';
import { useToast } from '@/lib/toast';
import { useResource } from '@/lib/use-resource';

const regionsSchema = regionSchema.array();
const daysSchema = calendarDaySchema.array();

/** Which region is served on which weekday, and the days that are different. */
export default function CalendarPage() {
  const { me } = useSession();
  const regions = useResource('/regions', regionsSchema);
  const days = useResource('/calendar', daysSchema);
  const retry = () => {
    regions.retry();
    days.retry();
  };
  if (!regions.data || !days.data) return <LoadState title="Lịch giao" back="/cai-dat" error={regions.error ?? days.error} retry={retry} />;
  const nameOf = new Map(regions.data.map(({ id, name }) => [id, name]));
  const active = regions.data.filter((region) => region.active);
  const admin = me.role === 'admin';
  return (
    <>
      <ScreenHeader title="Lịch giao" subtitle="Gợi ý khi tạo chuyến, không chặn ai" back="/cai-dat" />
      <div className="scroll pad" style={{ paddingBottom: 24 }}>
        <div className="stack">
          <Weekly regions={active} />
          <section style={{ display: 'grid', gap: 10 }}>
            <h2>Ngày riêng</h2>
            {days.data.length ? (
              <div className="list" style={{ borderRadius: 16 }}>
                {days.data.map((day) => (
                  <DayLine key={day.id} day={day} place={day.regionId ? (nameOf.get(day.regionId) ?? '') : 'Cả kho'} canRemove={admin} onGone={days.refresh} />
                ))}
              </div>
            ) : (
              <p className="mut">Chưa có ngày nghỉ hay ngày giao thêm nào sắp tới.</p>
            )}
          </section>
          {admin && <NewCalendarDay regions={active} onAdded={days.refresh} />}
        </div>
      </div>
    </>
  );
}

const Weekly = ({ regions }: { regions: Region[] }) => (
  <section style={{ display: 'grid', gap: 10 }}>
    <h2>Hằng tuần</h2>
    {!regions.length && <p className="mut">Chưa có khu vực nào. Khu vực tự có khi khách có địa chỉ.</p>}
    <div className="set">
      {regions.map(({ id, name, weekdays }) => (
        <Link key={id} href={`/cai-dat/khu-vuc/${id}`}>
          <span className="g">
            <h3>{name}</h3>
            <span className="s mut ln">{weekdays.length ? weekdays.map((day) => WEEKDAYS[day - 1]).join(', ') : 'Chưa đặt thứ nào'}</span>
          </span>
          <Icon name="next" />
        </Link>
      ))}
    </div>
  </section>
);

function DayLine({ day, place, canRemove, onGone }: { day: CalendarDay; place: string; canRemove: boolean; onGone: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const date = formatDate(day.date, vietnamDate(new Date()));
  async function remove() {
    setBusy(true);
    try {
      await apiSend('DELETE', `/calendar/${day.id}`);
      onGone();
    } catch (error) {
      toast(errorMessage(error));
      setBusy(false);
    }
  }
  return (
    <div className="tr">
      <span className="g">
        <h3 className="num">
          {date}, {day.kind === 'off' ? 'nghỉ giao' : 'giao thêm'}
        </h3>
        <span className="s mut ln">{[place, day.note].filter(Boolean).join(', ')}</span>
      </span>
      {canRemove && (
        <button type="button" className="lk" disabled={busy} aria-label={`Xóa ngày ${date}`} onClick={remove}>
          Xóa
        </button>
      )}
    </div>
  );
}
