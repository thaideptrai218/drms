'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { KmStone } from '@/components/ui/km-stone';
import { ScreenHeader } from '@/components/ui/screen-header';
import { formatKm, formatMinutes } from '@/lib/format-route';
import { lastPlace } from '@/lib/offline/driver-view';
import type { Driving } from '../use-driver';
import { showInstead } from '../use-part';
import { PostponeWhere } from './postpone-where';
import { savedBy } from './saved-by';
import { type InTime, sketchAnswer } from './use-replan';

/** Stops that "be back in time" picked, with the order it found for the others. */
export type Prepared = InTime;

interface PostponeScreenProps {
  driving: Driving;
  prepared: Prepared | null;
  onDone: () => void;
}

/** Choosing what to leave for another day. What that saves is a guess here, and asked for in the next step. */
export function PostponeScreen({ driving, prepared, onDone }: PostponeScreenProps) {
  const { view } = driving;
  const { remaining, trip, numberOf } = view;
  const [picked, setPicked] = useState<readonly string[]>(prepared?.leave ?? []);
  const [decided, setDecided] = useState(false);
  const chosen = remaining.filter(({ pointId }) => picked.includes(pointId));
  const close = () => {
    onDone();
    showInstead('');
  };
  if (decided && chosen.length) {
    const ready = prepared && prepared.leave.length === chosen.length && chosen.every(({ pointId }) => prepared.leave.includes(pointId)) ? prepared : null;
    return <PostponeWhere driving={driving} chosen={chosen} ready={ready} onBack={() => setDecided(false)} onDone={close} />;
  }
  const guess = savedBy(sketchAnswer(lastPlace(view).location, remaining, trip.depot.location, { skip: picked, keepFirst: false }), chosen.length);
  return (
    <>
      <ScreenHeader title="Để hôm khác" subtitle="Chọn điểm hôm nay không ghé nữa" onBack={close} />
      <div className="edbar" role="status">
        <span className="g">
          <b>{chosen.length ? `Về sớm hơn khoảng ${formatMinutes(guess.minutes)}` : 'Chưa chọn điểm nào'}</b>
          <span className="s mut">{chosen.length ? `Bớt ${formatKm(guess.km, true)}. Tạm tính theo đường chim bay` : 'Không tính là giao hỏng'}</span>
        </span>
      </div>
      <div className="scroll">
        <div className="list">
          {remaining.map((stop) => {
            const on = picked.includes(stop.pointId);
            return (
              <button
                key={stop.pointId}
                type="button"
                role="checkbox"
                aria-checked={on}
                className="tr"
                onClick={() => setPicked(on ? picked.filter((id) => id !== stop.pointId) : [...picked, stop.pointId])}
              >
                <KmStone>{numberOf(stop)}</KmStone>
                <span className="g">
                  <h3>{stop.name}</h3>
                  <span className="s mut num ln">{[stop.region, stop.invoices.map(({ code }) => code).join(', ')].filter(Boolean).join(', ')}</span>
                </span>
                <span className="cb">
                  <Icon name="ok" />
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="dock">
        <Button disabled={!chosen.length} onClick={() => setDecided(true)}>
          {chosen.length ? `Chọn ngày cho ${chosen.length} điểm` : 'Chọn điểm để lại'}
        </Button>
      </div>
    </>
  );
}
