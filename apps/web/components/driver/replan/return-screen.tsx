'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { KmStone } from '@/components/ui/km-stone';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { clockIn } from '@/lib/format-route';
import { idsOf, minutesHome, orderWith } from '@/lib/offline/driver-view';
import { useToast } from '@/lib/toast';
import { type Driving, messageOf } from '../use-driver';
import { showInstead } from '../use-part';
import { StartNotice } from './start-notice';
import { askInTime, type InTime, useStart } from './use-replan';

/** Minutes from now until a time of day today, such as "17:00". */
function minutesUntil(time: string) {
  const [hours, minutes] = time.split(':').map(Number);
  const at = new Date();
  at.setHours(hours ?? 0, minutes ?? 0, 0, 0);
  return Math.floor((at.getTime() - Date.now()) / 60_000);
}

/** Being back by a certain time, if need be by leaving the stops that cost the most. */
export function ReturnScreen({ driving, onChosen }: { driving: Driving; onChosen: (found: InTime) => void }) {
  const { view } = driving;
  const { remaining, numberOf } = view;
  const toast = useToast();
  const [time, setTime] = useState('17:00');
  const [found, setFound] = useState<InTime | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const where = useStart(driving);
  const leave = found ? remaining.filter(({ pointId }) => found.leave.includes(pointId)) : [];

  async function attempt(work: () => Promise<void>) {
    setBusy(true);
    setProblem('');
    try {
      await work();
    } catch (error) {
      setProblem(messageOf(error));
    }
    setBusy(false);
  }
  const ask = () =>
    attempt(async () => {
      const minutes = minutesUntil(time);
      if (minutes < 1) throw new Error('Giờ này đã qua. Chọn giờ muộn hơn.');
      setFound(await askInTime(driving, where.start!.at, minutes));
    });
  const follow = () =>
    attempt(async () => {
      const before = orderWith(view, idsOf(remaining));
      await driving.reorder(orderWith(view, found!.order, found!.exact ? 'google' : 'manual'), found!.exact ? null : 'sketch');
      await driving.look(null);
      toast('Đã đổi thứ tự', () => void driving.reorder(before, null).catch((error) => toast(messageOf(error))));
      showInstead('');
    });

  return (
    <>
      <ScreenHeader title="Về trước giờ" subtitle={`Còn ${remaining.length} điểm, đang dự kiến về khoảng ${clockIn(minutesHome(view))}`} onBack={() => showInstead('')} />
      <div className="scroll pad" style={{ paddingBottom: 20, display: 'grid', gap: 14, alignContent: 'start' }}>
        <label className="fld">
          <span>Muốn về tới kho lúc</span>
          <input
            type="time"
            value={time}
            onChange={(event) => {
              setTime(event.target.value);
              setFound(null);
            }}
          />
        </label>
        <StartNotice {...where} />
        <div aria-live="polite" style={{ display: 'grid', gap: 14 }}>
          {busy && !found && <Notice icon="wait">Đang tính đường.</Notice>}
          {found && !found.exact && <Notice icon="warn">Số tạm tính theo đường chim bay. {found.why}</Notice>}
          {found && !found.fits && (
            <Notice icon="warn">Không kịp. Để lại tất cả rồi về ngay thì vẫn phải khoảng {clockIn(found.minutes)} mới tới kho.</Notice>
          )}
          {found?.fits && !leave.length && <Notice icon="ok">Kịp. Ghé đủ {remaining.length} điểm vẫn về kho khoảng {clockIn(found.minutes)}.</Notice>}
          {found?.fits && leave.length > 0 && (
            <section>
              <h2>
                Để lại {leave.length} điểm thì về khoảng {clockIn(found.minutes)}
              </h2>
              <p className="mut">Đây là các điểm tốn nhiều thời gian nhất. Bước sau bỏ chọn được.</p>
              {leave.map((stop) => (
                <div key={stop.pointId} className="row" style={{ padding: '8px 0' }}>
                  <KmStone>{numberOf(stop)}</KmStone>
                  <span className="g">
                    <h3>{stop.name}</h3>
                    <span className="s mut ln">{stop.region}</span>
                  </span>
                </div>
              ))}
            </section>
          )}
        </div>
      </div>
      <div className="dock">
        {problem && (
          <div role="alert">
            <Notice icon="warn">{problem}</Notice>
          </div>
        )}
        {found?.fits && leave.length > 0 ? (
          <Button
            onClick={() => {
              onChosen(found);
              showInstead('de-hom-khac');
            }}
          >
            Xem {leave.length} điểm để lại
          </Button>
        ) : found?.fits ? (
          <Button disabled={busy} onClick={follow}>
            Đi theo thứ tự này
          </Button>
        ) : (
          <Button disabled={busy || !where.start || !time} onClick={ask}>
            {busy ? 'Đang tính' : 'Tính xem có kịp không'}
          </Button>
        )}
      </div>
    </>
  );
}
