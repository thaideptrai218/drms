'use client';

import { extraMinutes, FAR_MINUTES, navigationUrl, sameOrder, STOP_MINUTES } from '@drms/shared';
import { useState } from 'react';
import { RouteMap } from '@/components/map/route-map';
import { StopCard } from '@/components/map/stop-card';
import { Button, ButtonLink } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { KmStone } from '@/components/ui/km-stone';
import { Notice } from '@/components/ui/notice';
import { formatKm, formatMinutes, formatVnd } from '@/lib/format-route';
import type { RouteEditorState, RouteStop } from './use-route-editor';

interface RouteResultProps {
  editor: RouteEditorState;
  stops: RouteStop[];
  depot: RouteStop['location'];
  depotName: string;
  vndPerKm: number | null;
  saved: readonly string[] | null;
  saving: boolean;
  tripPath: string;
  onEdit: () => void;
  onSave: () => void;
}

/** What the trip costs in kilometres, time and fuel, and who comes after whom. */
export function RouteResult({ editor, stops, depot, depotName, vndPerKm, saved, saving, tripPath, onEdit, onSave }: RouteResultProps) {
  const { order, busy, price, problem } = editor;
  const [picked, setPicked] = useState<string | null>(null);
  const { km, minutes, legs, exact } = editor.figures(order);
  const byId = new Map(stops.map((stop) => [stop.id, stop]));
  const extra = extraMinutes(depot, order.map((id) => byId.get(id)!.location));
  const shorter = price?.sentKm ? price.sentKm - price.km : 0;
  const done = saved !== null && sameOrder(order, saved);
  const figure = (value: string, label: string) => (
    <span>
      <b>{value}</b>
      <span className="s mut">{label}</span>
    </span>
  );
  const shown = picked && byId.get(picked);
  const card = shown && (
    <StopCard number={order.indexOf(shown.id) + 1} name={shown.name} about={[shown.region, shown.codes.join(', ')]} location={shown.location} onClose={() => setPicked(null)}>
      {/* An order that is not saved yet would be lost on the way, so then it stays open behind. */}
      <ButtonLink className="g" href={`/khach/${shown.customerId}`} target={done ? undefined : '_blank'}>
        Xem chi tiết
      </ButtonLink>
      <a className="b alt" style={{ flex: 'none', width: 52, padding: 0 }} href={navigationUrl(shown.location)} target="_blank" rel="noreferrer" aria-label="Mở Google Maps">
        <Icon name="nav" />
      </a>
    </StopCard>
  );
  return (
    <>
      <RouteMap depot={depot} stops={stops} order={order} height="min(372px,42dvh)" lines={editor.linesOf(order)} highlight={picked} onPick={setPicked} card={card} />
      <ButtonLink href={tripPath} variant="text" className="ib fl" style={{ left: 12, width: 48, minHeight: 48, padding: 0, color: 'var(--ink)' }} aria-label="Quay lại">
        <Icon name="back" />
      </ButtonLink>
      <section className="sheet scroll" style={{ marginTop: -20, position: 'relative' }}>
        {busy ? (
          <h2 role="status">Đang tìm đường nhanh nhất</h2>
        ) : (
          <div className="fig num" role="status">
            {figure(exact ? formatKm(km) : `~${Math.round(km)} km`, exact ? 'quãng đường' : 'ước chừng')}
            {figure(formatMinutes(exact ? minutes : Math.round(minutes / 10) * 10), 'chạy xe')}
            {vndPerKm !== null && figure(formatVnd(km * vndPerKm), 'nhiên liệu')}
          </div>
        )}
        <p className="mut" style={{ margin: '12px 0 6px' }}>
          {shorter > 0.05 && <b style={{ color: 'var(--done)' }}>Ngắn hơn thứ tự quét {formatKm(shorter)}. </b>}
          Cả chuyến khoảng {formatMinutes(Math.round((minutes + order.length * STOP_MINUTES) / 5) * 5)}, tính cả dừng {STOP_MINUTES} phút mỗi khách. Số ước tính.
        </p>
        {problem && (
          <div role="alert" style={{ margin: '12px 0' }}>
            <Notice icon="warn">{problem}</Notice>
          </div>
        )}
        {!exact && !busy && (
          <button type="button" className="lk" onClick={() => void editor.ask({ way: 'measure', order }, () => 'Vẫn đi được theo thứ tự này.')}>
            <Icon name="road" />
            Tính đường thật cho thứ tự này
          </button>
        )}
        <div className="row sp">
          <h2>Thứ tự giao</h2>
          <button type="button" className="lk" disabled={busy || saving} onClick={onEdit}>
            <Icon name="move" />
            Sửa lộ trình
          </button>
        </div>
        <ol className="road">
          <li>
            <KmStone tone="depot">K</KmStone>
            <h3>{depotName}</h3>
          </li>
          {order.map((id, i) => {
            const { name, codes } = byId.get(id)!;
            return (
              <li key={id}>
                <KmStone>{i + 1}</KmStone>
                <span className="g">
                  <h3>{name}</h3>
                  <span className="s mut num ln">{codes.join(', ')}</span>
                  {extra[i]! >= FAR_MINUTES && <span className="s w ln">Điểm xa, thêm khoảng {Math.round(extra[i]! / 5) * 5} phút</span>}
                </span>
                {legs && <span className="s mut num">{formatMinutes(legs[i]!.minutes)}</span>}
              </li>
            );
          })}
          <li>
            <KmStone tone="depot">K</KmStone>
            <h3 className="g">Về kho</h3>
            {legs && <span className="s mut num">{formatMinutes(legs.at(-1)!.minutes)}</span>}
          </li>
        </ol>
      </section>
      <div className="dock">
        {done ? (
          <ButtonLink href={tripPath}>Xong</ButtonLink>
        ) : (
          <Button disabled={busy || saving} onClick={onSave}>
            {saving ? 'Đang lưu' : 'Đi theo đường này'}
          </Button>
        )}
      </div>
    </>
  );
}
