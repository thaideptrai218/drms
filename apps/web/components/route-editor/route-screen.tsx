'use client';

import { type Coordinates, sameOrder, type TripDetail } from '@drms/shared';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { apiSend, errorMessage } from '@/lib/api-client';
import { useToast } from '@/lib/toast';
import { OrderList } from './order-list';
import { RouteIdeas } from './route-ideas';
import { RouteResult } from './route-result';
import { TapOrderMap } from './tap-order-map';
import { stopsOf, useRouteEditor } from './use-route-editor';

/** In the address when the person asked for a new route, so that reloading does not pay for it again. */
export const ASK = 'tinh';

interface RouteScreenProps {
  trip: TripDetail;
  depot: { name: string; location: Coordinates };
}

/** One page for the whole decision, so that nothing is lost while going back and forth. */
export function RouteScreen({ trip, depot }: RouteScreenProps) {
  const router = useRouter();
  const toast = useToast();
  const wanted = useSearchParams().has(ASK);
  const stops = useMemo(() => stopsOf(trip), [trip]);
  const editor = useRouteEditor(trip, depot.location, stops);
  const [part, setPart] = useState<'result' | 'list' | 'tap' | 'ideas'>('result');
  const [saving, setSaving] = useState(false);
  const started = useRef(false);
  /** Orders whose roads were asked for by themselves, each one once. */
  const asked = useRef(new Set<string>());
  const tripPath = `/chuyen/${trip.id}`;
  const saved = trip.route && !trip.route.stale ? trip.route.order : null;
  const shared = { editor, stops, depot: depot.location };

  /** A decided order always shows its roads. The server knows those that were asked for before. */
  const showRoads = useEffectEvent(() => {
    const { order, price, busy, problem, ask } = editor;
    if (part !== 'result' || price || busy || problem || asked.current.has(order.join())) return;
    asked.current.add(order.join());
    void ask({ way: 'measure', order });
  });
  useEffect(() => {
    if (!wanted || started.current) return showRoads();
    started.current = true;
    window.history.replaceState(null, '', `${tripPath}/duong`);
    const { first, sketch, ask, change } = editor;
    // Only the first time is there a scan order worth comparing with.
    const question = { order: first, compare: trip.route === null && first.length > 1 };
    void ask(question, () => {
      change(sketch(first));
      return 'Đã xếp tạm theo đường chim bay, sửa lại được.';
    }).then((answer) => answer && change(answer.order));
  });

  async function save() {
    setSaving(true);
    editor.setProblem('');
    try {
      await apiSend('PUT', `${`/trips/${trip.id}`}/route`, { version: trip.version, order: editor.order, source: editor.price ? 'google' : 'manual' });
      toast('Đã lưu lộ trình');
      router.replace(tripPath);
    } catch (error) {
      editor.setProblem(errorMessage(error));
      setSaving(false);
    }
  }
  const show = (next: typeof part) => {
    editor.setProblem('');
    setPart(next);
  };

  if (part === 'list') {
    return (
      <OrderList
        {...shared}
        saved={saved}
        saving={saving}
        onBack={() => show('result')}
        onTapMap={() => show('tap')}
        onIdeas={() => show('ideas')}
        onSave={() => void save()}
      />
    );
  }
  if (part === 'tap') {
    return (
      <TapOrderMap
        {...shared}
        onBack={() => show('list')}
        onDone={(kept, left) => {
          toast(left ? `Giữ ${kept} điểm bạn chọn, phần còn lại đã xếp` : 'Đã xếp theo thứ tự bạn chạm');
          show('list');
        }}
      />
    );
  }
  if (part === 'ideas') return <RouteIdeas {...shared} onBack={() => show('list')} onUse={() => show('list')} />;
  return (
    <RouteResult
      {...shared}
      depotName={depot.name}
      vndPerKm={trip.vndPerKm}
      saved={saved && sameOrder(saved, editor.first) ? saved : null}
      saving={saving}
      tripPath={tripPath}
      onEdit={() => show('list')}
      onSave={() => void save()}
    />
  );
}
