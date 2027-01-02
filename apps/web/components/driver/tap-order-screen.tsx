'use client';

import { sketchFrom } from '@drms/shared';
import { useMemo, useState } from 'react';
import { TapMap } from '@/components/route-editor/tap-map';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { idsOf } from '@/lib/offline/driver-view';
import { useToast } from '@/lib/toast';
import { changeOrder } from './change-order';
import { type Driving, messageOf } from './use-driver';
import { showInstead } from './use-part';

/** The stops that are left, in the order they are tapped on the map. Works without a network. */
export function TapOrderScreen({ driving }: { driving: Driving }) {
  const { remaining, trip } = driving.view;
  const toast = useToast();
  const [tapped, setTaps] = useState<string[]>([]);
  const [problem, setProblem] = useState('');
  const places = useMemo(() => remaining.map(({ pointId: id, name, location }) => ({ id, name, location })), [remaining]);
  // A stop may be finished on another phone meanwhile.
  const taps = useMemo(() => tapped.filter((id) => places.some((place) => place.id === id)), [tapped, places]);
  const left = remaining.filter(({ pointId }) => !taps.includes(pointId));

  async function use() {
    const latest = remaining.find(({ pointId }) => pointId === taps.at(-1))!;
    try {
      await changeOrder(driving, [...taps, ...idsOf(sketchFrom(latest.location, left, trip.depot.location))], toast);
      showInstead('');
    } catch (error) {
      setProblem(messageOf(error));
    }
  }
  return (
    <TapMap depot={trip.depot.location} stops={places} taps={taps} onTaps={setTaps} live onBack={() => showInstead('')}>
      {problem && (
        <div role="alert">
          <Notice icon="warn">{problem}</Notice>
        </div>
      )}
      {taps.length > 0 && left.length > 0 && <p className="s mut">{left.length} điểm chưa chọn, app xếp tiếp phía sau.</p>}
      <Button disabled={!taps.length} onClick={use}>
        Đi theo thứ tự này
      </Button>
    </TapMap>
  );
}
