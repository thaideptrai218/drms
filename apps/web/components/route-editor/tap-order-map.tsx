'use client';

import { useState } from 'react';
import { RouteMap } from '@/components/map/route-map';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';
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
    <>
      <div className="g" style={{ minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        <RouteMap depot={depot} stops={stops} order={taps} height="100%" closed={false} onTap={(id) => !editor.busy && setTaps([...taps, id])} />
      </div>
      <button type="button" className="ib fl" style={{ left: 12 }} aria-label="Quay lại" onClick={onBack}>
        <Icon name="back" />
      </button>
      <div className="dock">
        <div className="row sp">
          <div className="g" aria-live="polite">
            <h2>{taps.length ? `Đã chọn ${taps.length} điểm` : 'Chạm khách muốn giao đầu tiên'}</h2>
            <p className="mut s">{latest ? `Mới nhất: ${latest.name}` : 'Rồi chạm lần lượt các khách sau'}</p>
          </div>
          <button type="button" className="ib" aria-label="Bỏ điểm vừa chạm" disabled={!taps.length || editor.busy} onClick={() => setTaps(taps.slice(0, -1))}>
            <Icon name="undo" />
          </button>
        </div>
        {editor.problem && (
          <div role="alert">
            <Notice icon="warn">{editor.problem}</Notice>
          </div>
        )}
        <Button disabled={!taps.length || editor.busy} onClick={() => void fill()}>
          {editor.busy ? 'Đang hỏi Google' : left.length ? `Để Google xếp ${left.length} điểm còn lại` : 'Tính đường đi'}
        </Button>
        {editor.problem && taps.length > 0 && (
          <Button variant="text" style={{ minHeight: 44 }} disabled={editor.busy} onClick={bySelf}>
            {left.length ? 'Tự xếp tạm các điểm còn lại' : 'Dùng thứ tự này, không tính'}
          </Button>
        )}
      </div>
    </>
  );
}
