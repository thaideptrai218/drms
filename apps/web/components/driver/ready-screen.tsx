'use client';

import { formatDate, vietnamDate } from '@drms/shared';
import { useEffect, useMemo, useState } from 'react';
import { RouteMap } from '@/components/map/route-map';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { currentPosition } from '@/lib/current-position';
import { askToPersist, keepPhotos, keepScreen } from '@/lib/offline/readiness';
import { type Driving, messageOf } from './use-driver';
import type { Roads } from './use-roads';

type Ready = { state: 'loading' } | { state: 'ready'; photosMissing: number } | { state: 'failed' };

/** The trip leaves only when it is on the phone, because the first stop may already have no signal. */
export function ReadyScreen({ driving, roads }: { driving: Driving; roads: Roads }) {
  const { view, driver } = driving;
  const { trip, count } = view;
  const [ready, setReady] = useState<Ready>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const stops = useMemo(() => trip.stops.map(({ pointId: id, name, location }) => ({ id, name, location })), [trip.stops]);
  const order = useMemo(() => stops.map(({ id }) => id), [stops]);

  useEffect(() => {
    let gone = false;
    async function prepare() {
      const photos = keepPhotos(driver.id, trip);
      void askToPersist();
      if (await keepScreen()) return window.location.reload();
      const photosMissing = await photos.catch(() => 0);
      if (!gone) setReady({ state: 'ready', photosMissing });
    }
    prepare().catch(() => !gone && setReady({ state: 'failed' }));
    return () => {
      gone = true;
    };
  }, [driver.id, trip, attempt]);

  async function begin() {
    setBusy(true);
    setProblem('');
    try {
      await driving.begin();
    } catch (error) {
      setProblem(messageOf(error));
      setBusy(false);
    }
  }

  return (
    <>
      <ScreenHeader title={trip.name} over={`Sẵn sàng đi, ${formatDate(trip.date, vietnamDate(new Date()))}`} back={`/chuyen/${trip.id}`} />
      <div className="scroll">
        <RouteMap depot={trip.depot.location} stops={stops} order={order} height="min(330px,38dvh)" lines={roads.now} later={roads.later} />
        <div className="pad" style={{ display: 'grid', gap: 12, paddingTop: 18, paddingBottom: 20 }} aria-live="polite">
          <div className="fig num">
            <span>
              <b>{count.total}</b>đơn
            </span>
            <span>
              <b>{stops.length}</b>điểm
            </span>
          </div>
          {ready.state === 'loading' && (
            <p className="row mut">
              <Icon name="wait" />
              Đang tải tuyến về máy
            </p>
          )}
          {ready.state === 'ready' && (
            <p className="row" style={{ color: 'var(--done)', fontWeight: 600 }}>
              <Icon name="ok" />
              Đã tải đủ tuyến, mất mạng vẫn dùng được
            </p>
          )}
          {ready.state === 'ready' && ready.photosMissing > 0 && <p className="s mut">Còn {ready.photosMissing} ảnh cửa hàng chưa tải được.</p>}
          {ready.state === 'failed' && (
            <Notice icon="warn">
              Chưa tải được app về máy. Nếu đi bây giờ thì phải giữ trang này mở khi mất mạng.{' '}
              <button
                type="button"
                className="lk"
                onClick={() => {
                  setReady({ state: 'loading' });
                  setAttempt(attempt + 1);
                }}
              >
                Tải lại
              </button>
            </Notice>
          )}
          <Notice icon="truck">Đường tính cho xe tải nhẹ, có thể thiếu biển cấm. Vẫn phải nhìn biển cấm tải trên đường.</Notice>
          <LocationTip />
          {problem && (
            <div role="alert">
              <Notice icon="warn">{problem}</Notice>
            </div>
          )}
        </div>
      </div>
      <div className="dock">
        <Button disabled={busy || ready.state === 'loading'} onClick={begin}>
          {busy ? 'Đang bắt đầu' : ready.state === 'loading' ? 'Đang tải tuyến' : ready.state === 'failed' ? 'Vẫn đi giao' : 'Bắt đầu đi giao'}
        </Button>
      </div>
    </>
  );
}

/** Asked for at the warehouse, where there is time to read, and not at the first door. */
function LocationTip() {
  const [off, setOff] = useState(false);
  const [problem, setProblem] = useState('');
  useEffect(() => {
    // Older iPhones cannot tell, and then nothing is said.
    void navigator.permissions?.query({ name: 'geolocation' }).then(({ state }) => setOff(state !== 'granted')).catch(() => undefined);
  }, []);
  if (!off) return null;
  return (
    <Notice icon="warn">
      {problem || 'Chưa bật vị trí. Vẫn giao được, nhưng kết quả sẽ thiếu GPS.'}{' '}
      <button type="button" className="lk" onClick={() => currentPosition().then(() => setOff(false), (error: Error) => setProblem(error.message))}>
        Bật vị trí
      </button>
    </Notice>
  );
}
