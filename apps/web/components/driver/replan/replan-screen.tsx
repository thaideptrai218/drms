'use client';

import { type PricedOrder, sameOrder, STOP_MINUTES, WORTH_MINUTES } from '@drms/shared';
import { useMemo, useState } from 'react';
import { RouteMap } from '@/components/map/route-map';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';
import { clockIn, formatKm, formatMinutes } from '@/lib/format-route';
import { idsOf, orderWith, roadsAlong } from '@/lib/offline/driver-view';
import { useToast } from '@/lib/toast';
import { type Driving, messageOf } from '../use-driver';
import { showInstead } from '../use-part';
import { StartNotice } from './start-notice';
import { useReplan, useStart } from './use-replan';

const linesOf = ({ legs }: PricedOrder) => legs.map(({ line }) => line);

/** The rest of the way from here, next to the order as it is. Nothing changes until the driver says so. */
export function ReplanScreen({ driving }: { driving: Driving }) {
  const { view } = driving;
  const { trip, remaining, stops } = view;
  const toast = useToast();
  const [keepFirst, setKeepFirst] = useState(view.nudge === 'first');
  const [chosen, setChosen] = useState<'now' | 'next' | null>(null);
  const [problem, setProblem] = useState('');
  const where = useStart(driving);
  const { start } = where;
  const { answer, retry } = useReplan(driving, start, { skip: [], keepFirst });
  const places = useMemo(() => remaining.map(({ pointId: id, name, location }) => ({ id, name, location })), [remaining]);
  const numbers = new Map(stops.map(({ pointId }, i) => [pointId, i + 1]));
  const names = new Map(remaining.map(({ pointId, name }) => [pointId, name]));

  const saved = answer ? answer.now.minutes - answer.next.minutes : 0;
  const same = answer && sameOrder(answer.now.order, answer.next.order);
  const worth = Boolean(answer && !same && saved >= WORTH_MINUTES);
  const choice = chosen ?? (worth ? 'next' : 'now');
  const shown = answer?.[choice];
  const order = shown?.order ?? idsOf(remaining);
  const lines = useMemo(() => (answer?.exact && shown ? linesOf(shown) : null), [answer, shown]);
  const other = useMemo(() => (answer?.exact && choice === 'next' && !same ? linesOf(answer.now) : null), [answer, choice, same]);

  async function use() {
    setProblem('');
    try {
      if (choice === 'next' && answer && !same) {
        const before = orderWith(view, idsOf(remaining));
        await driving.reorder(orderWith(view, answer.next.order, answer.exact ? 'google' : 'manual'), answer.exact ? null : 'sketch');
        if (answer.exact) {
          const at = new Map(remaining.map(({ pointId, location }) => [pointId, location]));
          await driving.keepRoads(roadsAlong([start!.at, ...answer.next.order.map((id) => at.get(id)!), trip.depot.location], linesOf(answer.next)));
        }
        await driving.look(null);
        toast('Đã đổi thứ tự', () => void driving.reorder(before, null).catch((error) => toast(messageOf(error))));
      } else await driving.remind(null);
      showInstead('');
    } catch (error) {
      setProblem(messageOf(error));
    }
  }

  const option = (id: 'now' | 'next', title: string, about: string) => {
    const { km, minutes } = answer![id];
    return (
      <button type="button" role="radio" aria-checked={choice === id} className="pick" onClick={() => setChosen(id)}>
        <u>
          <Icon name="ok" />
        </u>
        <span className="g">
          <h3>{title}</h3>
          <span className="s mut ln">{about}</span>
        </span>
        <span className="num" style={{ textAlign: 'right' }}>
          <b style={{ fontSize: 20 }}>{formatKm(km, !answer!.exact)}</b>
          <span className="s mut ln">Về kho khoảng {clockIn(minutes + remaining.length * STOP_MINUTES)}</span>
        </span>
      </button>
    );
  };

  return (
    <>
      <RouteMap depot={trip.depot.location} start={start?.at} stops={places} order={order} height="min(300px,34dvh)" ghost={other} lines={lines} />
      <button type="button" className="ib fl" style={{ left: 12 }} aria-label="Quay lại" onClick={() => showInstead('')}>
        <Icon name="back" />
      </button>
      <section className="sheet flat scroll" style={{ paddingTop: 14 }}>
        <h1>Tính lại từ đây</h1>
        <p className="mut">{start ? `${start.label}, qua ${remaining.length} điểm, về kho.` : `Còn ${remaining.length} điểm.`}</p>
        <div style={{ display: 'grid', gap: 10, margin: '12px 0' }} aria-live="polite">
          <StartNotice {...where} />
          {start && !answer && <Notice icon="wait">Đang tính đường.</Notice>}
          {answer && !answer.exact && (
            <Notice icon="warn">
              Số tạm tính theo đường chim bay. {answer.why}{' '}
              <button type="button" className="lk" onClick={retry}>
                Tính lại theo đường thật
              </button>
            </Notice>
          )}
          {answer && !worth && <Notice icon="ok">Thứ tự hiện tại vẫn ổn.</Notice>}
          {answer && (
            <div role="radiogroup" aria-label="Thứ tự" className="picks">
              {!same && option('next', 'Thứ tự mới', saved >= 1 ? `Sớm hơn ${answer.exact ? '' : 'khoảng '}${formatMinutes(saved)}` : 'Gần như nhau')}
              {option('now', 'Thứ tự hiện tại', 'Không đổi gì')}
            </div>
          )}
        </div>
        {remaining.length > 2 && (
          <button type="button" className="row" role="checkbox" aria-checked={keepFirst} style={{ minHeight: 48 }} onClick={() => setKeepFirst(!keepFirst)}>
            <span className="cb">
              <Icon name="ok" />
            </span>
            Vẫn ghé {remaining[0]!.name} trước
          </button>
        )}
        {answer && (
          <ol style={{ margin: '12px 0 0', padding: 0, listStyle: 'none' }}>
            {order.map((id, i) => (
              <li key={id} className="row" style={{ padding: '6px 0' }}>
                <b className="num" style={{ width: 28 }}>
                  {i + 1}
                </b>
                <span className="g">{names.get(id)}</span>
                {choice === 'next' && <span className="s mut num">đang là {numbers.get(id)}</span>}
              </li>
            ))}
          </ol>
        )}
      </section>
      <div className="dock">
        {problem && (
          <div role="alert">
            <Notice icon="warn">{problem}</Notice>
          </div>
        )}
        <Button disabled={!answer} onClick={use}>
          {choice === 'next' && !same ? 'Đổi sang thứ tự mới' : 'Giữ thứ tự hiện tại'}
        </Button>
      </div>
    </>
  );
}
