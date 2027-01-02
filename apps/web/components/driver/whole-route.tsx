'use client';

import { type DriverStop, formatDate, vietnamDate } from '@drms/shared';
import Link from 'next/link';
import { type CSSProperties, useMemo, useState } from 'react';
import { RouteMap } from '@/components/map/route-map';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';
import { PullSheet, type SheetStop, useSheetHeights } from '@/components/ui/pull-sheet';
import { idsOf, orderWith } from '@/lib/offline/driver-view';
import { useToast } from '@/lib/toast';
import { takeBack } from './confirm-sheet';
import { DriverStopCard } from './driver-stop-card';
import { LinkBar } from './link-bar';
import { NudgeCard } from './replan/nudge-card';
import { RouteStops } from './route-stops';
import { type Driving, messageOf } from './use-driver';
import { show, showInstead } from './use-part';
import type { Roads } from './use-roads';

/** What a running trip opens with: the way that is left, and every stop on it. */
export function WholeRoute({ driving, roads }: { driving: Driving; roads: Roads }) {
  const { view } = driving;
  const { trip, stops, remaining, finished, results, current, count } = view;
  const toast = useToast();
  const [problem, setProblem] = useState('');
  const [at, setAt] = useState<SheetStop>('half');
  const heights = useSheetHeights();
  /** The stop that was tapped on the map. */
  const [picked, setPicked] = useState<string | null>(null);
  const places = useMemo(() => stops.map(({ pointId: id, name, location }) => ({ id, name, location })), [stops]);
  const order = useMemo(() => places.map(({ id }) => id), [places]);
  const over = useMemo(() => idsOf(finished), [finished]);
  const today = vietnamDate(new Date());

  async function attempt(work: () => Promise<unknown>) {
    setProblem('');
    try {
      await work();
    } catch (error) {
      setProblem(messageOf(error));
    }
  }
  const correct = (stop: DriverStop, invoiceId: string, code: string) =>
    attempt(async () => {
      await takeBack(driving, [{ id: results[invoiceId]!.eventId, invoiceId }]);
      toast(`${code} trở lại chưa giao`);
      await driving.look({ pointId: stop.pointId, arrived: true });
      show('chi-tiet', stop.pointId);
    });

  const shown = stops.find(({ pointId }) => pointId === picked);
  function pick(id: string | null) {
    setPicked(id);
    // The card needs the room.
    if (id) setAt('low');
  }
  const card = shown && <DriverStopCard driving={driving} stop={shown} onClose={() => setPicked(null)} onDetail={() => show('chi-tiet', shown.pointId)} />;
  function pull(to: SheetStop) {
    setAt(to);
    if (to !== 'low') setPicked(null);
  }

  return (
    <>
      <LinkBar driving={driving} />
      <div className="g" style={{ position: 'relative', minHeight: 0 }}>
        <div className="mapscreen" style={{ '--sheet': `${heights[at]}px` } as CSSProperties}>
          <RouteMap depot={trip.depot.location} stops={places} order={order} height="100%" current={current?.pointId} finished={over} lines={roads.now} later={roads.later} live covered={at === 'full' ? heights.half : heights[at]} highlight={shown?.pointId} onPick={pick} card={card} />
          {current ? (
            <Link className="ib fl" style={{ left: 12 }} prefetch={false} href="/chuyen" aria-label="Về danh sách chuyến">
              <Icon name="back" />
            </Link>
          ) : (
            <button type="button" className="ib fl" style={{ left: 12 }} aria-label="Quay lại" onClick={() => showInstead('')}>
              <Icon name="back" />
            </button>
          )}
          <PullSheet
            label="Danh sách điểm giao"
            at={at}
            onAt={pull}
            heights={heights}
            head={
              <div style={{ paddingBottom: 8 }}>
                <h1>{remaining.length ? `Còn ${remaining.length} điểm` : 'Đã xong các điểm'}</h1>
                <p className="s mut num one">
                  {count.delivered} / {count.total} đơn đã giao
                  {count.back > 0 && `, ${count.back} đơn không giao hôm nay`}
                </p>
              </div>
            }
          >
            <progress className="bar" style={{ margin: '0 0 12px' }} max={count.total} value={count.total - count.open} aria-label="Số đơn đã xử lý" />
            {remaining.length > 1 && (
              <div className="tools">
                <button type="button" onClick={() => show('tinh-lai')}>
                  <Icon name="road" />
                  Tính lại đường
                </button>
                <button type="button" onClick={() => show('cham-ban-do')}>
                  <Icon name="tap" />
                  Chạm bản đồ
                </button>
                <button type="button" onClick={() => show('sua-thu-tu')}>
                  <Icon name="move" />
                  Sửa thứ tự
                </button>
              </div>
            )}
            <div style={{ display: 'grid', gap: 10 }} aria-live="polite">
              {roads.note && (
                <Notice icon={roads.failed ? 'warn' : 'wait'}>
                  {roads.note}{' '}
                  {roads.failed && (
                    <button type="button" className="lk" onClick={roads.retry}>
                      Tải lại đường
                    </button>
                  )}
                </Notice>
              )}
              {trip.date < today && (
                <Notice icon="warn">
                  Chuyến ngày {formatDate(trip.date, today)} chưa kết thúc.{' '}
                  <button type="button" className="lk" onClick={() => show('xong-som')}>
                    Kết thúc chuyến
                  </button>
                </Notice>
              )}
              {view.clash && (
                <Notice icon="warn">
                  Thứ tự vừa được đổi trên máy khác.
                  <span className="row">
                    <button type="button" className="lk" onClick={() => attempt(() => driving.reorder(orderWith(view, idsOf(remaining))))}>
                      Giữ thứ tự ở đây
                    </button>
                    <button type="button" className="lk" onClick={() => attempt(() => driving.reorder(null))}>
                      Dùng thứ tự kia
                    </button>
                  </span>
                </Notice>
              )}
              <NudgeCard driving={driving} />
              {problem && (
                <div role="alert">
                  <Notice icon="warn">{problem}</Notice>
                </div>
              )}
            </div>
            <RouteStops view={view} onCorrect={(...what) => void correct(...what)} />
            {remaining.length > 0 && (
              <Button variant="outline" style={{ marginTop: 24 }} onClick={() => show('xong-som')}>
                Hoàn thành chuyến sớm
              </Button>
            )}
          </PullSheet>
        </div>
      </div>
    </>
  );
}
