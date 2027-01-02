'use client';

import { type PointerEvent, type RefObject, useEffect, useRef, useState } from 'react';

const EDGE = 44;
const SPEED = 7;

export interface Drag {
  id: string;
  from: number;
  to: number;
}

/**
 * Drags rows of equal height by their grip, so that a normal swipe still scrolls the list. Rows are
 * moved directly in the page; React hears only when the place changes. Near an edge the list
 * scrolls by itself, and an interruption such as a phone call puts the row back.
 */
export function useRowDrag(list: RefObject<HTMLElement | null>, ids: readonly string[], onDrop: (from: number, to: number) => void) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  function start(event: PointerEvent, id: string) {
    const box = list.current;
    if (!box || stop.current) return;
    event.preventDefault();
    const rows = [...box.querySelectorAll<HTMLElement>('[data-row]')];
    const from = ids.indexOf(id);
    const row = rows[from]!;
    const height = row.offsetHeight;
    const { pointerId, clientY: startY } = event;
    const startScroll = box.scrollTop;
    let y = startY;
    let to = from;
    let frame = 0;
    row.classList.add('lift');
    setDrag({ id, from, to });

    const place = () => {
      const moved = y - startY + box.scrollTop - startScroll;
      const offset = Math.max(-from * height, Math.min((rows.length - 1 - from) * height, moved));
      const next = from + Math.round(offset / height);
      row.style.transform = `translateY(${offset}px)`;
      rows.forEach((other, i) => {
        if (other === row) return;
        const shift = i > from && i <= next ? -height : i < from && i >= next ? height : 0;
        other.style.transform = shift ? `translateY(${shift}px)` : '';
      });
      if (next !== to) {
        to = next;
        setDrag({ id, from, to });
      }
    };
    const scroll = () => {
      const { top, bottom } = box.getBoundingClientRect();
      const step = y < top + EDGE ? -SPEED : y > bottom - EDGE ? SPEED : 0;
      if (step) {
        box.scrollTop += step;
        place();
      }
      frame = requestAnimationFrame(scroll);
    };
    const onMove = (next: globalThis.PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      y = next.clientY;
      place();
    };
    const finish = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      row.classList.remove('lift');
      for (const each of rows) each.style.transform = '';
      stop.current = null;
      setDrag(null);
    };
    const onEnd = (last: globalThis.PointerEvent) => {
      if (last.pointerId !== pointerId) return;
      finish();
      if (last.type === 'pointerup' && to !== from) onDrop(from, to);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    frame = requestAnimationFrame(scroll);
    stop.current = finish;
  }
  return { drag, start };
}
