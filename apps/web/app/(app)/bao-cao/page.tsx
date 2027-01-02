'use client';

import {
  addDays,
  type DeliveryCounts,
  deliveryReportSchema,
  FAIL_REASON,
  formatDate,
  reportQuerySchema,
  TRIP_STATUS,
  undelivered,
  userSchema,
  vietnamDate,
} from '@drms/shared';
import Link from 'next/link';
import { useState } from 'react';
import { AppliedFilters, FilterButton } from '@/components/ui/filter';
import { Icon } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { useSession } from '@/lib/session';
import { useResource } from '@/lib/use-resource';

const usersSchema = userSchema.array();

/** Two days in one value, as a filter needs it. */
const daysOf = (value: string) => {
  const [from = '', to = ''] = value.split('/');
  return { from, to };
};

/** What came of the invoices that went along on trips of certain days. */
export default function ReportPage() {
  const { me } = useSession();
  return me.role === 'driver' ? <ReportScreen /> : <StaffReport />;
}

function StaffReport() {
  const { data, error } = useResource('/users', usersSchema);
  const label = error ? 'Người giao (chưa tải được danh sách)' : 'Người giao';
  return <ReportScreen people={{ label, options: [{ value: '', label: 'Mọi người' }, ...(data ?? []).map(({ id, name }) => ({ value: id, label: name }))] }} />;
}

function ReportScreen({ people }: { people?: { label: string; options: { value: string; label: string }[] } }) {
  const today = vietnamDate(new Date());
  const defaults: Record<string, string> = { days: `${today}/${today}`, ...(people && { driverId: '' }) };
  const [values, setValues] = useState(defaults);
  const describe = (value: string) => {
    const { from, to } = daysOf(value);
    return from === to ? formatDate(from, today) : `${formatDate(from, today)} đến ${formatDate(to, today)}`;
  };
  const filter = {
    groups: {
      days: {
        label: 'Ngày của chuyến',
        options: [
          { value: `${today}/${today}`, label: 'Hôm nay' },
          { value: `${addDays(today, -6)}/${today}`, label: '7 ngày' },
          { value: `${today.slice(0, 8)}01/${today}`, label: 'Tháng này' },
        ],
        custom: {
          input: (value: string, onValue: (value: string) => void) => {
            const { from, to } = daysOf(value);
            const day = (label: string, shown: string, next: (date: string) => string) => (
              <label className="fld g">
                <span>{label}</span>
                <input type="date" value={shown} onChange={(event) => event.target.value && onValue(next(event.target.value))} />
              </label>
            );
            return (
              <div className="row" style={{ gap: 10, marginTop: 12 }}>
                {day('Từ ngày', from, (date) => `${date}/${to}`)}
                {day('Đến ngày', to, (date) => `${from}/${date}`)}
              </div>
            );
          },
          describe,
          problem: (value: string) => reportQuerySchema.safeParse(daysOf(value)).error?.issues[0]?.message,
        },
      },
      ...(people && { driverId: people }),
    },
    values,
    defaults,
    onApply: setValues,
  };
  const query = new URLSearchParams({ ...daysOf(values.days!), ...(values.driverId && { driverId: values.driverId }) }).toString();
  return (
    <>
      <ScreenHeader title="Báo cáo giao hàng" subtitle={<span className="num">Chuyến ngày {describe(values.days!)}</span>} back="/chuyen" action={<FilterButton {...filter} />} />
      <div className="scroll pad" style={{ paddingBottom: 24 }}>
        <AppliedFilters {...filter} />
        <Report key={query} query={query} today={today} />
      </div>
    </>
  );
}

const UNDELIVERED: [keyof DeliveryCounts, string][] = [
  ['failed', 'Mang về kho'],
  ['rescheduled', 'Hẹn ngày khác'],
  ['retry', 'Giao lại cuối tuyến, chưa xong'],
  ['open', 'Chưa có kết quả'],
];

function Report({ query, today }: { query: string; today: string }) {
  const { data, error, retry } = useResource(`/reports/delivery?${query}`, deliveryReportSchema);
  if (!data) {
    return (
      <div aria-live="polite" aria-busy={!error} style={{ marginTop: 14 }}>
        {error && (
          <Notice icon="warn">
            {error}{' '}
            <button type="button" className="lk" onClick={retry}>
              Thử lại
            </button>
          </Notice>
        )}
      </div>
    );
  }
  const { counts, reasons, trips, needsReview } = data;
  if (!trips.length) return <p className="mut" style={{ marginTop: 18 }}>Không có chuyến nào đã đi trong những ngày này.</p>;
  const line = (label: string, value: number, strong = false) => (
    <div key={label} className="row sp" style={{ padding: '7px 0' }}>
      <dt>{label}</dt>
      <dd className="num">{strong ? <b style={{ fontSize: 22 }}>{value}</b> : value}</dd>
    </div>
  );
  const again = trips.reduce((total, trip) => total + trip.counts.total, 0) - counts.total;
  return (
    <div style={{ display: 'grid', gap: 18, marginTop: 16 }}>
      <section className="sheet" style={{ borderRadius: 16 }}>
        <p className="num" style={{ lineHeight: 1.1 }}>
          <b style={{ fontSize: 56, color: 'var(--done)' }}>{counts.delivered}</b>
          <span style={{ fontSize: 20 }}> trên {counts.total} đơn đã giao</span>
        </p>
        <progress className="bar" max={counts.total} value={counts.delivered} aria-label="Phần đã giao" />
        <dl style={{ marginTop: 10 }}>
          {line('Chưa giao', undelivered(counts), true)}
          <div style={{ paddingLeft: 16 }}>{UNDELIVERED.filter(([kind]) => counts[kind]).map(([kind, label]) => line(label, counts[kind]))}</div>
          {counts.postponed > 0 && line('Để hôm khác', counts.postponed, true)}
        </dl>
        {again > 0 && <p className="s mut">{again} lượt đi thêm của đơn đã có ở chuyến khác. Ở đây mỗi đơn chỉ tính một lần.</p>}
      </section>
      {needsReview > 0 && <Notice icon="warn">{needsReview} đơn có kết quả cần đối chiếu, nên số trên có thể còn đổi.</Notice>}
      {reasons.length > 0 && (
        <section>
          <h2>Vì sao chưa giao</h2>
          <dl>{reasons.map(({ reason, times }) => line(FAIL_REASON[reason], times))}</dl>
        </section>
      )}
      <section>
        <div className="row sp" style={{ marginBottom: 8 }}>
          <h2>{trips.length} chuyến</h2>
          <a className="lk" href={`/api/reports/delivery.csv?${query}`} download>
            <Icon name="file" />
            Tải CSV
          </a>
        </div>
        <div className="list" style={{ borderRadius: 16 }}>
          {trips.map(({ id, name, date, status, driver, counts: each }) => (
            <Link key={id} className="tr" href={`/chuyen/${id}`}>
              <span className="g">
                <h3>{name}</h3>
                <span className="s mut num ln">
                  {formatDate(date, today)}, {driver.name}
                  {status === 'running' && `, ${TRIP_STATUS.running.toLowerCase()}`}
                </span>
                <span className="s num ln">
                  Đã giao {each.delivered} trên {each.total}
                  {undelivered(each) > 0 && `, chưa giao ${undelivered(each)}`}
                  {each.postponed > 0 && `, để hôm khác ${each.postponed}`}
                </span>
              </span>
              <Icon name="next" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
