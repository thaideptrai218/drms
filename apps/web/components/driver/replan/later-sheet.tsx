'use client';

import { type DriverStop, moveStop } from '@drms/shared';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { idsOf, orderWith } from '@/lib/offline/driver-view';
import { useToast } from '@/lib/toast';
import { type Driving, messageOf } from '../use-driver';
import { showInstead } from '../use-part';

/** For a shop that is closed just now. Not a failed delivery, so it leaves no result. */
export function LaterSheet({ driving, stop }: { driving: Driving; stop: DriverStop }) {
  const { view } = driving;
  const toast = useToast();
  const [problem, setProblem] = useState('');
  const ids = idsOf(view.remaining);
  const at = ids.indexOf(stop.pointId);
  const after = ids.length - 1 - at;

  async function move(by: number, label: string) {
    try {
      const before = orderWith(view, ids);
      await driving.reorder(orderWith(view, moveStop(ids, at, at + by)));
      await driving.look(null);
      toast(`${stop.name}: ghé lại ${label.toLowerCase()}`, () => void driving.reorder(before).catch((error) => toast(messageOf(error))));
      showInstead('');
    } catch (error) {
      setProblem(messageOf(error));
    }
  }
  return (
    <div className="ov">
      <section className="sheet" role="dialog" aria-modal="true" aria-label="Ghé lại sau">
        <h1>Ghé lại {stop.name} khi nào?</h1>
        <div className="picks" style={{ margin: '16px 0' }}>
          {[1, 3]
            .filter((by) => by < after)
            .map((by) => (
              <button key={by} type="button" className="pick" onClick={() => void move(by, `Sau ${by} điểm`)}>
                <h3>Sau {by} điểm nữa</h3>
              </button>
            ))}
          <button type="button" className="pick" disabled={!after} onClick={() => void move(after, 'Cuối tuyến')}>
            <h3>Cuối tuyến</h3>
          </button>
        </div>
        {problem && (
          <div role="alert">
            <Notice icon="warn">{problem}</Notice>
          </div>
        )}
        <Button variant="text" onClick={() => showInstead('')}>
          Giữ nguyên
        </Button>
      </section>
    </div>
  );
}
