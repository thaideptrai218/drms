'use client';

import { type PointerEvent, type ReactNode, useRef, useState } from 'react';
import { Icon } from './icon';

const MOST = 5;
const STEP = 1.6;
const DOUBLE = 2.5;
const WHOLE = { scale: 1, x: 0, y: 0 };
interface Point {
  x: number;
  y: number;
}

/** A picture over the whole screen: two fingers, a wheel, a double tap or the buttons zoom, one finger moves. */
export function PhotoViewer({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const stage = useRef<HTMLDivElement>(null);
  const fingers = useRef(new Map<number, Point>());
  const [view, setView] = useState(WHOLE);

  /** Measured from the middle of the stage, which is also where the picture grows from. */
  const fromMiddle = ({ clientX, clientY }: { clientX: number; clientY: number }): Point => {
    const { left, top, width, height } = stage.current!.getBoundingClientRect();
    return { x: clientX - left - width / 2, y: clientY - top - height / 2 };
  };
  /** Keeps what was under `from` under `to`. */
  function zoom(by: number, from: Point = { x: 0, y: 0 }, to = from) {
    const { clientWidth, clientHeight } = stage.current!;
    setView((old) => {
      const scale = Math.min(MOST, Math.max(1, old.scale * by));
      const within = (value: number, size: number) => Math.max(-1, Math.min(1, value / (((scale - 1) * size) / 2 || 1))) * (((scale - 1) * size) / 2);
      const grown = scale / old.scale;
      return { scale, x: within(to.x - (from.x - old.x) * grown, clientWidth), y: within(to.y - (from.y - old.y) * grown, clientHeight) };
    });
  }
  function grip() {
    const all = [...fingers.current.values()];
    const middle = { x: all.reduce((sum, { x }) => sum + x, 0) / all.length, y: all.reduce((sum, { y }) => sum + y, 0) / all.length };
    return { middle, apart: all.length > 1 ? Math.hypot(all[0]!.x - all[1]!.x, all[0]!.y - all[1]!.y) : 0 };
  }
  function move(event: PointerEvent) {
    if (!fingers.current.has(event.pointerId)) return;
    const before = grip();
    fingers.current.set(event.pointerId, fromMiddle(event));
    const after = grip();
    zoom(before.apart && after.apart ? after.apart / before.apart : 1, before.middle, after.middle);
  }
  const lift = (event: PointerEvent) => void fingers.current.delete(event.pointerId);

  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label={label} onKeyDown={(event) => event.key === 'Escape' && onClose()}>
      <div
        ref={stage}
        className="stage"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          fingers.current.set(event.pointerId, fromMiddle(event));
        }}
        onPointerMove={move}
        onPointerUp={lift}
        onPointerCancel={lift}
        onDoubleClick={(event) => (view.scale > 1 ? setView(WHOLE) : zoom(DOUBLE, fromMiddle(event)))}
        onWheel={(event) => zoom(event.deltaY < 0 ? 1.15 : 1 / 1.15, fromMiddle(event))}
      >
        <div style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}>{children}</div>
      </div>
      <button type="button" className="ib fl" style={{ right: 12 }} aria-label="Đóng ảnh" autoFocus onClick={onClose}>
        <Icon name="x" />
      </button>
      <div className="zoom">
        <button type="button" className="ib" aria-label="Thu nhỏ" disabled={view.scale <= 1} onClick={() => zoom(1 / STEP)}>
          <Icon name="minus" />
        </button>
        <output className="num">{Math.round(view.scale * 100)}%</output>
        <button type="button" className="ib" aria-label="Phóng to" disabled={view.scale >= MOST} onClick={() => zoom(STEP)}>
          <Icon name="plus" />
        </button>
      </div>
    </div>
  );
}
