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
import { Icon } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { useSession } from '@/lib/session';
import { useResource } from '@/lib/use-resource';

const usersSchema = userSchema.array();

/** What came of the invoices that went along on trips of certain days. */
export default function ReportPage() {
  const { me } = useSession();
  const today = vietnamDate(new Date());
  const ranges = [
    { label: 'Hôm nay', from: today, to: today },
    { label: '7 ngày', from: addDays(today, -6), to: today },
    { label: 'Tháng này', from: `${today.slice(0, 8)}01`, to: today },
  ];
  const [range, setRange] = useState({ from: today, to: today });
  const [driverId, setDriverId] = useState('');
  const valid = reportQuerySchema.safeParse(range);
  const query = new URLSearchParams({ ...range, ...(driverId && { driverId }) }).toString();
  const day = (which: 'from' | 'to', label: string) => (
    <label className="fld g">
      <span>{label}</span>
      <input type="date" value={range[which]} onChange={(event) => event.target.value && setRange({ ...range, [which]: event.target.value })} />
    </label>
  );
  return (
    <>
      <ScreenHeader title="Báo cáo giao hàng" subtitle="Theo ngày của chuyến" back="/chuyen" />
      <div className="scroll pad" style={{ paddingBottom: 24 }}>
        <div className="chips" style={{ marginBottom: 10 }}>
          {ranges.map(({ label, from, to }) => (
            <button key={label} type="button" className="chip" aria-pressed={range.from === from && range.to === to} onClick={() => setRange({ from, to })}>
              {label}
            </button>
          ))}
        </div>
        <div className="row" style={{ gap: 10 }}>
          {day('from', 'Từ ngày')}
          {day('to', 'Đến ngày')}
        </div>
        {me.role !== 'driver' && <DriverFilter value={driverId} onValue={setDriverId} />}
        {valid.success ? (
          <Report key={query} query={query} today={today} />
        ) : (
          <div role="alert" style={{ marginTop: 14 }}>
            <Notice icon="warn">{valid.error.issues[0]!.message}</Notice>
          </div>
        )}
      </div>
    </>
  );
}

function DriverFilter({ value, onValue }: { value: string; onValue: (id: string) => void }) {
  const { data, error } = useResource('/users', usersSchema);
  if (error) return <p className="mut" style={{ marginTop: 10 }}>Chưa tải được danh sách người giao.</p>;
  return (
    <div className="chips sc" role="group" aria-label="Người giao" style={{ marginTop: 10 }}>
      {[{ id: '', name: 'Mọi người' }, ...(data ?? [])].map(({ id, name }) => (
        <button key={id} type="button" className="chip" aria-pressed={id === value} onClick={() => onValue(id)}>
          {name}
        </button>
      ))}
    </div>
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
