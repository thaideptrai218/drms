'use client';

import { guessKm, moveStop, sameOrder } from '@drms/shared';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { KmStone } from '@/components/ui/km-stone';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { useRowDrag } from '@/components/route-editor/use-row-drag';
import { orderWith } from '@/lib/offline/driver-view';
import { useToast } from '@/lib/toast';
import { type Driving, messageOf } from './use-driver';
import { showInstead } from './use-part';

/** Changes what is left, on the phone alone. Finished stops are not here, so they cannot move. */
export function OrderScreen({ driving }: { driving: Driving }) {
  const { view } = driving;
  const toast = useToast();
  const list = useRef<HTMLDivElement>(null);
  const before = view.remaining.map(({ pointId }) => pointId);
  const [changed, setOrder] = useState(before);
  const [problem, setProblem] = useState('');
  // A stop may be finished on another phone meanwhile.
  const order = [...changed.filter((id) => before.includes(id)), ...before.filter((id) => !changed.includes(id))];
  const { drag, start } = useRowDrag(list, order, (from, to) => setOrder(moveStop(order, from, to)));
  const seen = drag ? moveStop(order, drag.from, drag.to) : order;
  const stops = new Map(view.remaining.map((stop) => [stop.pointId, stop]));
  const { location: depot } = view.trip.depot;
  const km = (ids: readonly string[]) => guessKm([...ids.map((id) => stops.get(id)!.location), depot]);
  const diff = Math.round(km(seen) - km(before));

  async function save() {
    try {
      await driving.reorder(orderWith(view, order));
      await driving.look(null);
      toast('Đã đổi thứ tự');
      showInstead('');
    } catch (error) {
      setProblem(messageOf(error));
    }
  }
  return (
    <>
      <ScreenHeader title="Sửa thứ tự" subtitle={`Còn ${order.length} điểm`} onBack={() => showInstead('ca-tuyen')} />
      <div className="edbar" role="status">
        <span className="g">
          <b>{sameOrder(seen, before) ? 'Kéo dòng để đổi thứ tự' : diff > 0 ? `Dài thêm khoảng ${diff} km` : diff < 0 ? `Ngắn hơn khoảng ${-diff} km` : 'Quãng đường gần như không đổi'}</b>
          <span className="s mut">Tạm tính theo đường chim bay</span>
        </span>
      </div>
      <div className="scroll edl" ref={list}>
        <ol className="road">
          {order.map((id, i) => (
            <li key={id} data-row className="rw">
              <span className="rr">
                <KmStone>{seen.indexOf(id) + 1}</KmStone>
                <span className="g">
                  <h3>{stops.get(id)!.name}</h3>
                  <span className="s mut ln">{stops.get(id)!.region}</span>
                </span>
                <button type="button" className="ib" disabled={i === 0} aria-label={`Đưa ${stops.get(id)!.name} lên đầu`} onClick={() => setOrder(moveStop(order, i, 0))}>
                  <Icon name="undo" />
                </button>
                <span className="grip" aria-hidden="true" onPointerDown={(event) => event.button === 0 && start(event, id)}>
                  <Icon name="grip" />
                </span>
              </span>
            </li>
          ))}
        </ol>
      </div>
      <div className="dock">
        {problem && (
          <div role="alert">
            <Notice icon="warn">{problem}</Notice>
          </div>
        )}
        <Button disabled={sameOrder(order, before)} onClick={save}>
          Đi theo thứ tự này
        </Button>
      </div>
    </>
  );
}
