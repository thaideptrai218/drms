'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { PhotoViewer } from '@/components/ui/photo-viewer';
import { keepPhotos, keepScreen } from '@/lib/offline/readiness';
import { ConfirmSheet } from './confirm-sheet';
import { EarlyFinishScreen } from './early-finish-screen';
import { FailedScreen } from './failed-screen';
import { FinishScreen } from './finish-screen';
import { OrderScreen } from './order-screen';
import { OutboxScreen } from './outbox-screen';
import { ReplanScreen } from './replan/replan-screen';
import { ReadyScreen } from './ready-screen';
import { ShopPhoto } from './shop-photo';
import { StopScreen } from './stop-screen';
import { TapOrderScreen } from './tap-order-screen';
import { type Driving, useDriver } from './use-driver';
import { showInstead, usePart, usePartStop } from './use-part';
import { type Roads, useRoads } from './use-roads';
import { WholeRoute } from './whole-route';

/** Everything between leaving the warehouse and coming back. One page, so that it opens without a network. */
export function DriverApp() {
  const state = useDriver();
  const { view, driver, problem, slow } = state;
  if (!view || !driver) {
    return (
      <>
        <div className="scroll pad" style={{ paddingTop: 24 }} aria-live="polite" aria-busy={!problem}>
          {slow && !problem && <Notice icon="wait">Đang khởi động máy chủ, khoảng 1 phút.</Notice>}
          {problem && <Notice icon="warn">{problem}</Notice>}
        </div>
        {problem && (
          <div className="dock">
            <Button onClick={state.retry}>Thử lại</Button>
          </div>
        )}
      </>
    );
  }
  const driving: Driving = { ...state, view, driver };
  return <Trip driving={driving} />;
}

function Trip({ driving }: { driving: Driving }) {
  // Asked for at the warehouse, so that they are on the phone before the signal is gone.
  const roads = useRoads(driving);
  return driving.view.trip.status === 'running' ? <Running driving={driving} roads={roads} /> : <ReadyScreen driving={driving} roads={roads} />;
}

function Running({ driving, roads }: { driving: Driving; roads: Roads }) {
  const part = usePart();
  const about = usePartStop();
  const { view, driver } = driving;
  const { trip, current } = view;

  useEffect(() => {
    // A second phone joins a trip that is already on its way. A version that is there stays until the end.
    if (process.env.NODE_ENV !== 'production' || !navigator.serviceWorker || !window.caches) return;
    void caches.has('tai-xe').then(async (kept) => {
      if (!kept) await keepScreen();
      await keepPhotos(driver.id, trip);
    }).catch(() => undefined);
    // Once per trip is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [driver.id, trip.id]);

  if (part === 'hang-doi') return <OutboxScreen driving={driving} />;
  if (part === 'ca-tuyen') return <WholeRoute driving={driving} roads={roads} />;
  if (part === 'xong-som') return <EarlyFinishScreen driving={driving} />;
  const looked = view.stops.find(({ pointId }) => pointId === about) ?? current;
  if (looked && (part === 'chi-tiet' || part === 'anh')) {
    return (
      <>
        <StopScreen driving={driving} stop={looked} />
        {part === 'anh' && looked.photo && (
          <PhotoViewer label={`Ảnh ${looked.name}`} onClose={() => showInstead('chi-tiet', looked.pointId)}>
            <ShopPhoto key={looked.photo} userId={driver.id} customerId={looked.customerId} photo={looked.photo} />
          </PhotoViewer>
        )}
      </>
    );
  }
  if (!current) return <FinishScreen driving={driving} />;
  if (part === 'tinh-lai') return <ReplanScreen driving={driving} />;
  if (part === 'cham-ban-do') return <TapOrderScreen driving={driving} />;
  if (part === 'sua-thu-tu') return <OrderScreen driving={driving} />;
  if (part === 'khong-giao') return <FailedScreen key={current.pointId} driving={driving} stop={current} />;
  if (part === 'xac-nhan') {
    return (
      <>
        <StopScreen driving={driving} stop={current} />
        <ConfirmSheet key={current.pointId} driving={driving} stop={current} />
      </>
    );
  }
  return <WholeRoute driving={driving} roads={roads} />;
}
