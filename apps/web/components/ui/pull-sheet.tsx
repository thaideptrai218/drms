'use client';

import { type PointerEvent, type ReactNode, useRef, useSyncExternalStore } from 'react';

export type SheetStop = 'low' | 'half' | 'full';
const STOPS: readonly SheetStop[] = ['low', 'half', 'full'];
/** Low leaves the handle and the title. Full leaves the button to go back. */
const LOW = 96;
const ABOVE_FULL = 76;
/** Less than this is a tap. */
const SLIP = 6;
/** Pixels in a millisecond that count as a flick. */
const FLICK = 0.4;

const subscribe = (tell: () => void) => {
  window.addEventListener('resize', tell);
  return () => window.removeEventListener('resize', tell);
};

/** How many pixels of the screen the sheet takes at each stop. */
export function useSheetHeights(): Record<SheetStop, number> {
  const screen = useSyncExternalStore(subscribe, () => window.innerHeight, () => 800);
  return { low: LOW, half: Math.round(screen * 0.56), full: screen - ABOVE_FULL };
}

interface PullSheetProps {
  /** Which part is shown, for people who cannot see it. */
  label: string;
  at: SheetStop;
  onAt: (at: SheetStop) => void;
  heights: Record<SheetStop, number>;
  head: ReactNode;
  children: ReactNode;
}

/**
 * A sheet over the map that is pulled up and down by its head. Its height is in `--sheet` of the
 * element around it, so that what floats above the sheet moves along.
 */
export function PullSheet({ label, at, onAt, heights, head, children }: PullSheetProps) {
  const sheet = useRef<HTMLElement>(null);
  const pull = useRef<{ y: number; height: number; going: boolean; last: { y: number; time: number }; speed: number }>(null);
  const size = (pixels: number) => sheet.current!.parentElement!.style.setProperty('--sheet', `${pixels}px`);

  function start(event: PointerEvent) {
    if (event.button !== 0) return;
    pull.current = { y: event.clientY, height: sheet.current!.offsetHeight, going: false, last: { y: event.clientY, time: event.timeStamp }, speed: 0 };
  }
  function move(event: PointerEvent<HTMLElement>) {
    const now = pull.current;
    if (!now) return;
    if (!now.going) {
      if (Math.abs(event.clientY - now.y) < SLIP) return;
      now.going = true;
      // From here on it is no tap on a button in the head.
      event.currentTarget.setPointerCapture(event.pointerId);
      sheet.current!.classList.add('pulled');
    }
    const time = event.timeStamp - now.last.time;
    if (time > 0) now.speed = (now.last.y - event.clientY) / time;
    now.last = { y: event.clientY, time: event.timeStamp };
    size(Math.min(heights.full, Math.max(heights.low, now.height + now.y - event.clientY)));
  }
  function end() {
    const now = pull.current;
    pull.current = null;
    if (!now?.going) return;
    sheet.current!.classList.remove('pulled');
    const height = now.height + now.y - now.last.y;
    const nearest = STOPS.reduce((best, each) => (Math.abs(heights[each] - height) < Math.abs(heights[best] - height) ? each : best));
    const flung = now.speed > FLICK ? STOPS.find((each) => heights[each] > height) : now.speed < -FLICK ? STOPS.findLast((each) => heights[each] < height) : undefined;
    const next = flung ?? nearest;
    // Also when it goes back to where it was, which changes nothing for React.
    size(heights[next]);
    onAt(next);
  }

  return (
    <section ref={sheet} className="sheet pull" aria-label={label}>
      <div className="pullhead" onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        <button type="button" className="handle" aria-expanded={at !== 'low'} aria-label={at === 'low' ? 'Mở danh sách' : 'Thu gọn danh sách'} onClick={() => onAt(at === 'low' ? 'half' : 'low')} />
        {head}
      </div>
      <div className="scroll pullbody" inert={at === 'low'}>
        {children}
      </div>
    </section>
  );
}
