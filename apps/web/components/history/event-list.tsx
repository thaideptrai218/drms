import type { EventHistory } from '@drms/shared';
import { formatTime } from '@/lib/format-result';
import { ResultLine } from './result-line';

const VERDICT = { applied: '', same: 'Trùng với kết quả đã có', conflict: 'Trái với kết quả đã có', late: 'Gửi về khi chuyến đã đóng' };
/** Above this the clock of the phone, or its network, is worth knowing about. */
const LATE_MS = 10 * 60_000;

/** Everything that was reported about one invoice, oldest first. */
export function EventList({ events }: { events: readonly EventHistory[] }) {
  return (
    <ol className="list" style={{ padding: 0, listStyle: 'none', borderRadius: 16 }}>
      {events.map(({ id, outcome, reason, date, verdict, by, office, why, at, receivedAt, hasGps, trip }) => (
        <li key={id} className="tr">
          <span className="g">
            <h3>
              <ResultLine result={{ outcome, reason, date }} />
            </h3>
            <span className="s mut num ln">
              {office ? `${by} ghi hộ hoặc sửa` : by}, {formatTime(at)}
              {Date.parse(receivedAt) - Date.parse(at) > LATE_MS && `, máy chủ nhận ${formatTime(receivedAt)}`}
            </span>
            <span className="s mut ln">
              {trip.name}
              {!office && !hasGps && ', không có GPS'}
            </span>
            {why && <span className="s ln">{why}</span>}
            {VERDICT[verdict] && <span className="s w ln">{VERDICT[verdict]}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}
