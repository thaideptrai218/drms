'use client';

import type { DriverStop } from '@drms/shared';
import { type CSSProperties, useMemo, useState } from 'react';
import { ResultLine } from '@/components/history/result-line';
import { RouteMap } from '@/components/map/route-map';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { KmStone } from '@/components/ui/km-stone';
import { Notice } from '@/components/ui/notice';
import { PullSheet, type SheetStop, useSheetHeights } from '@/components/ui/pull-sheet';
import { idsOf, orderWith } from '@/lib/offline/driver-view';
import { useToast } from '@/lib/toast';
import { takeBack } from './confirm-sheet';
import { DriverStopCard } from './driver-stop-card';
import { type Driving, messageOf } from './use-driver';
import { show, showInstead } from './use-part';
import type { Roads } from './use-roads';

/** Every stop of the trip. Any of them can be next, whatever the order says. */
export function WholeRoute({ driving, roads }: { driving: Driving; roads: Roads }) {
  const { view } = driving;
  const { trip, stops, remaining, finished, results, current, numberOf } = view;
  const toast = useToast();
  const [problem, setProblem] = useState('');
  const [at, setAt] = useState<SheetStop>('half');
  const heights = useSheetHeights();
  /** The stop that was tapped on the map. */
  const [picked, setPicked] = useState<string | null>(null);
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

  const shown = stops.find(({ pointId }) => pointId === picked);
  function pick(id: string | null) {
    setPicked(id);
    // The card needs the room.
    if (id) setAt('low');
  }
  const card = shown && <DriverStopCard driving={driving} stop={shown} onClose={() => setPicked(null)} onVisit={() => void visit(shown)} onFirst={() => void first(shown)} />;
  function pull(to: SheetStop) {
    setAt(to);
    if (to !== 'low') setPicked(null);
  }

  return (
    <div className="mapscreen" style={{ '--sheet': `${heights[at]}px` } as CSSProperties}>
      <RouteMap depot={trip.depot.location} stops={places} order={order} height="100%" current={current?.pointId} finished={over} lines={roads.now} later={roads.later} live covered={at === 'full' ? heights.half : heights[at]} highlight={shown?.pointId} onPick={pick} card={card} />
      <button type="button" className="ib fl" style={{ left: 12 }} aria-label="Quay lại" onClick={() => showInstead('')}>
        <Icon name="back" />
      </button>
      <PullSheet
        label="Danh sách điểm giao"
        at={at}
        onAt={pull}
        heights={heights}
        head={
          <div className="row sp" style={{ paddingBottom: 8 }}>
            <div className="g">
              <h1>{remaining.length ? `Còn ${remaining.length} điểm` : 'Đã xong các điểm'}</h1>
              {(roads.note || current) && <p className="s mut one">{roads.note || `Đang tới ${current!.name}`}</p>}
            </div>
            {remaining.length > 1 && (
              <button type="button" className="lk" onClick={() => show('sua-thu-tu')}>
                <Icon name="move" />
                Sửa thứ tự
              </button>
            )}
          </div>
        }
      >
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
                  <button type="button" className="lk" aria-label={`Sửa kết quả ${code}`} onClick={() => void correct(stop, id, code)}>
                    Sửa
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))}
        {remaining.length > 0 && (
          <Button variant="outline" style={{ marginTop: 24 }} onClick={() => show('xong-som')}>
            Hoàn thành chuyến sớm
          </Button>
        )}
      </PullSheet>
    </div>
  );
}
