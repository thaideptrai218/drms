'use client';

import { sameOrder } from '@drms/shared';
import { useState } from 'react';
import { RouteMap } from '@/components/map/route-map';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';
import { formatKm, formatMinutes } from '@/lib/format-route';
import type { RouteEditorState, RouteStop } from './use-route-editor';

interface RouteIdeasProps {
  editor: RouteEditorState;
  stops: RouteStop[];
  depot: RouteStop['location'];
  onBack: () => void;
  onUse: () => void;
}

type Choice = 'mine' | 'fastest' | 'reverse' | 'regions' | 'sketch';

/** Other ways to drive the same stops. The road service is asked when one is tapped, not before. */
export function RouteIdeas({ editor, stops, depot, onBack, onUse }: RouteIdeasProps) {
  const { order } = editor;
  const [choice, setChoice] = useState<Choice>('mine');
  const [keep, setKeep] = useState(false);
  /** Answers by choice; those of the other setting of `keep` are kept too. */
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const regions = new Set(stops.map(({ region }) => region)).size;
  const slot = (each: Choice) => (each === 'fastest' ? `fastest ${keep}` : each);
  const local: Partial<Record<Choice, string[]>> = { mine: order, reverse: order.toReversed(), sketch: editor.sketch(order) };
  const orderOf = (each: Choice) => local[each] ?? answers[slot(each)];
  const mine = editor.figures(order);

  async function pick(next: Choice, kept = keep) {
    setChoice(next);
    const key = next === 'fastest' ? `fastest ${kept}` : next;
    if (local[next] || answers[key]) return;
    const answer = await editor.ask(
      next === 'regions' ? { way: 'regions', order } : { order, keepFirst: kept ? 1 : 0, keepLast: kept },
      () => 'Các cách còn lại vẫn dùng được.',
    );
    if (answer) setAnswers((old) => ({ ...old, [key]: answer.order }));
    else setChoice('mine');
  }

  const options: { id: Choice; title: string; about: string }[] = [
    { id: 'mine', title: 'Bản của bạn', about: 'Đang sửa' },
    { id: 'fastest', title: 'App gợi ý', about: 'Nhanh nhất theo đường thật' },
    ...(regions > 1 && !keep ? [{ id: 'regions' as const, title: 'Đi hết từng khu', about: 'Xong khu này mới sang khu khác' }] : []),
    ...(!keep
      ? [
          { id: 'reverse' as const, title: 'Đi ngược chiều', about: 'Khách cuối thành khách đầu' },
          { id: 'sketch' as const, title: 'Xếp tạm', about: 'Theo đường chim bay, không cần mạng' },
        ]
      : []),
  ];
  const shown = orderOf(choice) ?? order;
  const other = choice === 'mine' ? null : editor.linesOf(order);
  const compare = (next: string[]) => {
    if (sameOrder(next, order)) return 'Giống bản của bạn';
    const theirs = editor.figures(next);
    const diff = theirs.km - mine.km;
    const exact = theirs.exact && mine.exact;
    if (Math.abs(diff) < (exact ? 0.05 : 1)) return 'Dài gần như bản của bạn';
    return `${diff < 0 ? 'Ngắn hơn' : 'Dài hơn'} ${formatKm(Math.abs(diff), !exact)}`;
  };

  return (
    <>
      <RouteMap depot={depot} stops={stops} order={shown} height="min(330px,36dvh)" ghost={other} lines={editor.linesOf(shown)} />
      <button type="button" className="ib fl" style={{ left: 12 }} aria-label="Quay lại" onClick={onBack}>
        <Icon name="back" />
      </button>
      <section className="sheet flat scroll" style={{ paddingTop: 14 }}>
        <div className="row sp">
          <h2>Chọn lộ trình</h2>
          {other && (
            <span className="s mut row" style={{ gap: 6 }}>
              <i className="lg" />
              bản của bạn
            </span>
          )}
        </div>
        {editor.problem && (
          <div role="alert" style={{ marginTop: 12 }}>
            <Notice icon="warn">{editor.problem}</Notice>
          </div>
        )}
        <div style={{ display: 'grid', gap: 8, margin: '12px 0' }} role="radiogroup" aria-label="Lộ trình">
          {options.map(({ id, title, about }) => {
            const known = orderOf(id);
            const figures = known && editor.figures(known);
            return (
              <button key={id} type="button" className="pick" role="radio" aria-checked={id === choice} disabled={editor.busy} onClick={() => void pick(id)}>
                <u>
                  <Icon name="ok" />
                </u>
                <span className="g">
                  <h3>{title}</h3>
                  <span className="s mut ln">{id === 'mine' || !known ? about : compare(known)}</span>
                </span>
                {figures ? (
                  <span className="num" style={{ textAlign: 'right' }}>
                    <b style={{ fontSize: 20 }}>{figures.exact ? formatKm(figures.km) : `~${Math.round(figures.km)} km`}</b>
                    <span className="s mut ln">{figures.exact ? formatMinutes(figures.minutes) : 'ước chừng'}</span>
                  </span>
                ) : (
                  <span className="s" style={{ color: 'var(--go)', fontWeight: 600 }}>{editor.busy && id === choice ? 'Đang hỏi' : 'Bấm để tính'}</span>
                )}
              </button>
            );
          })}
        </div>
        {order.length > 2 && (
          <button
            type="button"
            className="row"
            role="checkbox"
            aria-checked={keep}
            disabled={editor.busy}
            style={{ minHeight: 48 }}
            onClick={() => {
              const next = !keep;
              setKeep(next);
              if (choice === 'fastest') void pick('fastest', next);
              else if (next) setChoice('mine');
            }}
          >
            <span className="cb">
              <Icon name="ok" />
            </span>
            Giữ nguyên khách đầu và khách cuối
          </button>
        )}
      </section>
      <div className="dock">
        <Button
          disabled={editor.busy || !orderOf(choice)}
          onClick={() => {
            editor.change(shown);
            onUse();
          }}
        >
          {choice === 'mine' ? 'Giữ bản của tôi' : 'Dùng lộ trình này'}
        </Button>
      </div>
    </>
  );
}
