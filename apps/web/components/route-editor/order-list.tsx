'use client';

import { moveStop, sameOrder } from '@drms/shared';
import { useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { RouteMap } from '@/components/map/route-map';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { KmStone } from '@/components/ui/km-stone';
import { Notice } from '@/components/ui/notice';
import { formatKm, formatMinutes } from '@/lib/format-route';
import type { RouteEditorState, RouteStop } from './use-route-editor';
import { useRowDrag } from './use-row-drag';

interface OrderListProps {
  editor: RouteEditorState;
  stops: RouteStop[];
  depot: RouteStop['location'];
  saved: readonly string[] | null;
  saving: boolean;
  onBack: () => void;
  onTapMap: () => void;
  onIdeas: () => void;
  onSave: () => void;
}

/** Drag a row by its grip, or tap it and use the buttons. Nothing here asks the road service by itself. */
export function OrderList({ editor, stops, depot, saved, saving, onBack, onTapMap, onIdeas, onSave }: OrderListProps) {
  const { order, busy, problem } = editor;
  const list = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const { drag, start } = useRowDrag(list, order, editor.move);
  const view = drag ? moveStop(order, drag.from, drag.to) : order;
  const byId = new Map(stops.map((stop) => [stop.id, stop]));
  const unchanged = saved !== null && sameOrder(order, saved);

  // Buttons move the row away from under the finger, so the list follows it.
  useLayoutEffect(() => {
    if (selected) list.current?.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
  }, [order, selected]);

  const at = selected ? order.indexOf(selected) : -1;
  const last = order.length - 1;
  const moves = [
    { label: 'Đầu tiên', to: 0 },
    { label: 'Sớm hơn', to: Math.max(0, at - 1) },
    { label: 'Muộn hơn', to: Math.min(last, at + 1) },
    { label: 'Cuối cùng', to: last },
  ];

  return (
    <>
      <RouteMap depot={depot} stops={stops} order={view} height="min(330px,36dvh)" highlight={drag?.id ?? selected} onPick={(id) => !busy && setSelected(id)} ghost={drag && editor.linesOf(order)} lines={editor.linesOf(view)} />
      <button type="button" className="ib fl" style={{ left: 12 }} aria-label="Quay lại" onClick={onBack}>
        <Icon name="back" />
      </button>
      <div className="fl row" style={{ right: 12, gap: 8 }}>
        <button
          type="button"
          className="ib"
          aria-label="Hoàn tác"
          disabled={!editor.canUndo || busy}
          onClick={() => {
            setSelected(null);
            editor.undo();
          }}
        >
          <Icon name="undo" />
        </button>
        <button type="button" className="tbw" disabled={busy} onClick={onIdeas}>
          <Icon name="road" />
          Gợi ý
        </button>
      </div>
      <div className="edbar">
        <div className="g" role="status">
          <Strip editor={editor} view={view} dropAt={drag && drag.to + 1} />
        </div>
        <button type="button" className="lk" disabled={busy} onClick={onTapMap}>
          <Icon name="tap" />
          Chạm bản đồ
        </button>
      </div>
      <div className="scroll edl" ref={list}>
        {problem && (
          <div style={{ padding: '12px 12px 0 0' }} role="alert">
            <Notice icon="warn">{problem}</Notice>
          </div>
        )}
        <ol className="road">
          <li style={{ minHeight: 52 }}>
            <KmStone tone="depot">K</KmStone>
            <span className="mut">Xuất phát từ kho</span>
          </li>
          {order.map((id, i) => {
            const { name, codes, region } = byId.get(id)!;
            const on = id === selected && !drag;
            return (
              <li key={id} data-row className={on ? 'rw sel' : 'rw'}>
                <span className="rr">
                  <KmStone>{view.indexOf(id) + 1}</KmStone>
                  <span className="g">
                    <button type="button" aria-expanded={on} disabled={busy} onClick={() => setSelected(on ? null : id)}>
                      <h3>{name}</h3>
                      <span className="s mut num ln">{[region, codes.join(', ')].filter(Boolean).join(', ')}</span>
                    </button>
                  </span>
                  <span
                    className="grip"
                    aria-hidden="true"
                    onPointerDown={(event) => {
                      if (busy || event.button !== 0) return;
                      // An open row is taller than the others, so it closes before rows are measured.
                      if (selected) flushSync(() => setSelected(null));
                      start(event, id);
                    }}
                  >
                    <Icon name="grip" />
                  </span>
                </span>
                {on && (
                  <span className="acts">
                    {moves.map(({ label, to }, n) => (
                      <button key={label} type="button" disabled={busy || to === i || (n === 1 && i === 0) || (n === 2 && i === last)} onClick={() => editor.move(i, to)}>
                        {label}
                      </button>
                    ))}
                  </span>
                )}
              </li>
            );
          })}
          <li style={{ minHeight: 52 }}>
            <KmStone tone="depot">K</KmStone>
            <span className="mut">Về kho</span>
          </li>
        </ol>
      </div>
      <div className="dock">
        {busy || saving ? (
          <Button disabled>{busy ? 'Đang tính đường đi' : 'Đang lưu'}</Button>
        ) : unchanged ? (
          <Button disabled>Chưa có thay đổi</Button>
        ) : editor.price ? (
          <Button onClick={onSave}>Lưu lộ trình</Button>
        ) : (
          <>
            <Button onClick={() => void editor.ask({ way: 'measure', order }, () => 'Vẫn lưu và đi được theo thứ tự này.')}>Tính lại đường đi</Button>
            <Button variant="text" style={{ minHeight: 44 }} onClick={onSave}>
              Lưu luôn, không tính
            </Button>
          </>
        )}
      </div>
    </>
  );
}

/** How long it is, and what the change in hand does to that. */
function Strip({ editor, view, dropAt }: { editor: RouteEditorState; view: readonly string[]; dropAt: number | null }) {
  const now = editor.figures(view);
  const diff = Math.round(now.km - editor.figures(editor.lastPriced).km);
  const change = diff > 0 ? `dài thêm khoảng ${diff} km` : diff < 0 ? `ngắn hơn khoảng ${-diff} km` : 'gần như không đổi';
  if (editor.busy) return <b>Đang tính đường</b>;
  if (dropAt) {
    return (
      <>
        <b>Thả để giao thứ {dropAt}</b>
        <span className="s mut">{change}</span>
      </>
    );
  }
  if (now.exact) {
    return (
      <>
        <b className="num">
          {formatKm(now.km)}, {formatMinutes(now.minutes)}
        </b>
        <span className="s mut">Kéo dòng để đổi thứ tự</span>
      </>
    );
  }
  const first = sameOrder(view, editor.lastPriced);
  return (
    <>
      <b className="num">Khoảng {Math.round(now.km)} km</b>
      <span className="s w">{first ? 'chưa tính đường' : `${change}, tạm tính`}</span>
    </>
  );
}
