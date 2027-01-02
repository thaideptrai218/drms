'use client';

import { type DriverStop, navigationUrl } from '@drms/shared';
import { useMemo, useState } from 'react';
import { ResultLine } from '@/components/history/result-line';
import { RouteMap } from '@/components/map/route-map';
import { Icon } from '@/components/ui/icon';
import { KmStone } from '@/components/ui/km-stone';
import { Notice } from '@/components/ui/notice';
import { idsOf, orderWith } from '@/lib/offline/driver-view';
import { useToast } from '@/lib/toast';
import { takeBack } from './confirm-sheet';
import { type Driving, messageOf } from './use-driver';
import { show, showInstead } from './use-part';

/** Every stop of the trip. Any of them can be next, whatever the order says. */
export function WholeRoute({ driving }: { driving: Driving }) {
  const { view } = driving;
  const { trip, stops, remaining, finished, results, current, numberOf } = view;
  const toast = useToast();
  const [problem, setProblem] = useState('');
  const places = useMemo(() => stops.map(({ pointId: id, name, location }) => ({ id, name, location })), [stops]);
  const order = useMemo(() => places.map(({ id }) => id), [places]);
  const over = useMemo(() => idsOf(finished), [finished]);

  async function attempt(work: () => Promise<unknown>) {
    setProblem('');
    try {
      await work();
    } catch (error) {
      setProblem(messageOf(error));
    }
  }
  const visit = async (stop: DriverStop) => {
    await driving.look({ pointId: stop.pointId, arrived: false });
    showInstead('');
  };
  const first = (stop: DriverStop) =>
    attempt(async () => {
      await driving.reorder(orderWith(view, [stop.pointId, ...remaining.filter((each) => each !== stop).map(({ pointId }) => pointId)]), remaining.length > 2 ? 'first' : undefined);
      await visit(stop);
    });
  const correct = (stop: DriverStop, invoiceId: string, code: string) =>
    attempt(async () => {
      await takeBack(driving, [{ id: results[invoiceId]!.eventId, invoiceId }]);
      toast(`${code} trở lại chưa giao`);
      await driving.look({ pointId: stop.pointId, arrived: true });
      showInstead('');
    });

  return (
    <>
      <RouteMap depot={trip.depot.location} stops={places} order={order} height="min(300px,34dvh)" current={current?.pointId} finished={over} />
      <button type="button" className="ib fl" style={{ left: 12 }} aria-label="Quay lại" onClick={() => showInstead('')}>
        <Icon name="back" />
      </button>
      <section className="sheet scroll" style={{ marginTop: -20, position: 'relative' }}>
        <div className="row sp" style={{ marginBottom: 6 }}>
          <h1>Còn {remaining.length} điểm</h1>
          {remaining.length > 1 && (
            <button type="button" className="lk" onClick={() => show('sua-thu-tu')}>
              <Icon name="move" />
              Sửa thứ tự
            </button>
          )}
        </div>
        {view.clash && (
          <Notice icon="warn">
            Thứ tự vừa được đổi trên máy khác.
            <span className="row">
              <button type="button" className="lk" onClick={() => attempt(() => driving.reorder(orderWith(view, remaining.map(({ pointId }) => pointId))))}>
                Giữ thứ tự ở đây
              </button>
              <button type="button" className="lk" onClick={() => attempt(() => driving.reorder(null))}>
                Dùng thứ tự kia
              </button>
            </span>
          </Notice>
        )}
        {problem && (
          <div role="alert">
            <Notice icon="warn">{problem}</Notice>
          </div>
        )}
        {remaining.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, margin: '8px 0 14px' }}>
            <button type="button" className="pick" onClick={() => show('tinh-lai')}>
              <h3>Tính lại từ đây</h3>
            </button>
            <button type="button" className="pick" onClick={() => show('de-hom-khac')}>
              <h3>Để hôm khác</h3>
            </button>
            <button type="button" className="pick" onClick={() => show('ve-truoc-gio')}>
              <h3>Về trước giờ</h3>
            </button>
            <a className="pick" href={navigationUrl(trip.depot.location)} target="_blank" rel="noreferrer" onClick={() => void driving.remind('depot')}>
              <h3>Ghé kho rồi đi tiếp</h3>
            </a>
          </div>
        )}
        <ol className="road">
          {remaining.map((stop) => (
            <li key={stop.pointId}>
              <KmStone tone={stop === current ? 'current' : 'next'}>{numberOf(stop)}</KmStone>
              <button type="button" className="g" style={{ minHeight: 50 }} onClick={() => void visit(stop)}>
                <h3>{stop.name}</h3>
                <span className="s mut num ln">{[stop.region, stop.invoices.map(({ code }) => code).join(', ')].filter(Boolean).join(', ')}</span>
                {stop.invoices.some(({ id }) => results[id]?.outcome === 'retry_end') && <span className="s w ln">Giao lại</span>}
              </button>
              {stop === current ? (
                <b className="s" style={{ color: 'var(--here)' }}>
                  Đang tới
                </b>
              ) : (
                <button type="button" className="lk" onClick={() => void first(stop)}>
                  Giao trước
                </button>
              )}
            </li>
          ))}
          <li>
            <KmStone tone="depot">K</KmStone>
            <h3 className="g">Về kho</h3>
            <button type="button" className="lk" onClick={() => show('ve-kho')}>
              Kết thúc
            </button>
          </li>
        </ol>
        {/* Needs the newest list of the server, so it is a page of its own. */}
        { }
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
                  <button type="button" className="lk" aria-label={`Sửa kết quả ${code}`} onClick={() => void correct(stop, id, code)}>
                    Sửa
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>
    </>
  );
}
