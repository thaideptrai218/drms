import type { DriverStop } from '@drms/shared';
import { ResultLine } from '@/components/history/result-line';
import { Icon } from '@/components/ui/icon';
import { KmStone } from '@/components/ui/km-stone';
import type { DriverView } from '@/lib/offline/driver-view';
import { show } from './use-part';

interface RouteStopsProps {
  view: DriverView;
  onCorrect: (stop: DriverStop, invoiceId: string, code: string) => void;
}

/** Every stop of the trip: those left in their order, then those that are done. */
export function RouteStops({ view, onCorrect }: RouteStopsProps) {
  const { trip, remaining, finished, results, current, numberOf } = view;
  return (
    <>
      <ol className="road">
        {remaining.map((stop) => (
          <li key={stop.pointId}>
            <KmStone tone={stop === current ? 'current' : 'next'}>{numberOf(stop)}</KmStone>
            <button type="button" className="g row" style={{ minHeight: 50 }} onClick={() => show('chi-tiet', stop.pointId)}>
              <span className="g">
                {stop === current && (
                  <b className="s ln" style={{ color: 'var(--here)' }}>
                    Đang tới
                  </b>
                )}
                <h3>{stop.name}</h3>
                <span className="s mut num ln">{[stop.region, stop.invoices.map(({ code }) => code).join(', ')].filter(Boolean).join(', ')}</span>
                {stop.invoices.some(({ id }) => results[id]?.outcome === 'retry_end') && <span className="s w ln">Giao lại</span>}
              </span>
              <span className="lk">Chi tiết</span>
            </button>
          </li>
        ))}
        <li>
          <KmStone tone="depot">K</KmStone>
          <h3 className="g">Về kho</h3>
        </li>
      </ol>
      {/* Needs the newest list of the server, so it is a page of its own. */}
      <a className="lk" href={`/chuyen/${trip.id}/chon`}>
        <Icon name="plus" />
        Thêm hóa đơn, cần có mạng
      </a>
      {finished.length > 0 && <h2 style={{ margin: '18px 0 4px' }}>Đã xử lý</h2>}
      {finished.map((stop) => (
        <div key={stop.pointId} className="row" style={{ padding: '8px 0', alignItems: 'flex-start' }}>
          <KmStone tone={stop.invoices.every(({ id }) => results[id]?.outcome === 'delivered') ? 'done' : 'muted'}>{numberOf(stop)}</KmStone>
          <div className="g">
            <h3>{stop.name}</h3>
            {stop.invoices.map(({ id, code }) => (
              <div key={id} className="row sp">
                <span>
                  <span className="s mut num ln">{code}</span>
                  <ResultLine result={results[id]!} />
                </span>
                <button type="button" className="lk" aria-label={`Sửa kết quả ${code}`} onClick={() => onCorrect(stop, id, code)}>
                  Sửa
                </button>
              </div>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}
