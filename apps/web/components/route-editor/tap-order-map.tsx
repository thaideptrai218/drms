'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { TapMap } from './tap-map';
import type { RouteEditorState, RouteStop } from './use-route-editor';

interface TapOrderMapProps {
  editor: RouteEditorState;
  stops: RouteStop[];
  depot: RouteStop['location'];
  onBack: () => void;
  /** The order is decided; `kept` stops were chosen by hand. */
  onDone: (kept: number, left: number) => void;
}

/** Tap the customers to visit first, one after the other; the rest is worked out. */
export function TapOrderMap({ editor, stops, depot, onBack, onDone }: TapOrderMapProps) {
  const [taps, setTaps] = useState<string[]>([]);
  const left = editor.order.filter((id) => !taps.includes(id));
  const latest = stops.find(({ id }) => id === taps.at(-1));

  function bySelf() {
    editor.change([...taps, ...editor.sketch(left, latest!.location)]);
    onDone(taps.length, left.length);
  }
  async function fill() {
    const order = [...taps, ...left];
    const answer = await editor.ask({ way: left.length > 1 ? 'best' : 'measure', order, keepFirst: taps.length });
    if (!answer) return;
    editor.change(answer.order);
    onDone(taps.length, left.length);
  }

  return (
    <TapMap depot={depot} stops={stops} taps={taps} onTaps={setTaps} disabled={editor.busy} onBack={onBack}>
      {editor.problem && (
        <div role="alert">
          <Notice icon="warn">{editor.problem}</Notice>
        </div>
      )}
      <Button disabled={!taps.length || editor.busy} onClick={() => void fill()}>
        {editor.busy ? 'Đang tính đường' : left.length ? `Để app xếp ${left.length} điểm còn lại` : 'Tính đường đi'}
      </Button>
      {editor.problem && taps.length > 0 && (
        <Button variant="text" style={{ minHeight: 44 }} disabled={editor.busy} onClick={bySelf}>
          {left.length ? 'Tự xếp tạm các điểm còn lại' : 'Dùng thứ tự này, không tính'}
        </Button>
      )}
    </TapMap>
  );
}
