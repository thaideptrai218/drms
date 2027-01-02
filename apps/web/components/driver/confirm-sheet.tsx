'use client';

import type { DeliveryEvent, DriverStop } from '@drms/shared';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';
import { openInvoices } from '@/lib/offline/driver-view';
import { NO_POSITION, type Position, positionNow } from '@/lib/offline/position';
import { useToast } from '@/lib/toast';
import { type Driving, messageOf } from './use-driver';
import { showInstead } from './use-part';

/** Takes results back, as one more result for each. */
export function takeBack(driving: Driving, events: readonly Pick<DeliveryEvent, 'id' | 'invoiceId'>[], next?: Parameters<Driving['record']>[2]) {
  const drafts = events.map(({ id, invoiceId }) => ({ invoiceId, outcome: 'pending' as const, reason: null, date: null, replaces: id }));
  return driving.record(drafts, NO_POSITION, next);
}

/** The code on the paper is compared before anything counts as delivered. */
export function ConfirmSheet({ driving, stop }: { driving: Driving; stop: DriverStop }) {
  const toast = useToast();
  const open = openInvoices(stop, driving.view.results);
  const many = open.length > 1;
  const [ticked, setTicked] = useState(() => open.slice(0, 1).map(({ id }) => id));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  // Starts while the codes are compared, so that confirming rarely has to wait for it.
  const position = useRef<Promise<Position>>(undefined);
  useEffect(() => {
    position.current ??= positionNow();
  }, []);
  const chosen = open.filter(({ id }) => ticked.includes(id));

  async function confirm() {
    setBusy(true);
    setProblem('');
    try {
      const where = (await position.current) ?? NO_POSITION;
      const events = await driving.record(
        chosen.map(({ id }) => ({ invoiceId: id, outcome: 'delivered', reason: null, date: null, replaces: null })),
        where,
      );
      const left = open.length - chosen.length;
      const undo = () => void takeBack(driving, events).catch((error) => toast(messageOf(error)));
      toast(left ? `Đã lưu ${chosen.length} đơn. Còn ${left} đơn chưa giao ở điểm này` : `Đã giao ${stop.name}`, undo);
      if (left) await driving.look({ pointId: stop.pointId, arrived: true });
      showInstead(left ? 'khong-giao' : '');
    } catch (error) {
      setProblem(messageOf(error));
      setBusy(false);
    }
  }

  return (
    <div className="ov">
      <section className="sheet" role="dialog" aria-modal="true" aria-label="Xác nhận đã giao">
        <h1>So mã với phiếu giấy</h1>
        <p className="mut" style={{ margin: '6px 0 16px' }}>
          {stop.name}
          {many && '. Chỉ chọn đơn đã giao.'}
        </p>
        <div className="picks">
          {open.map(({ id, code }) => {
            const on = ticked.includes(id);
            return (
              <button key={id} type="button" role="checkbox" aria-checked={on} className="pick num" disabled={busy} onClick={() => setTicked(on ? ticked.filter((each) => each !== id) : [...ticked, id])}>
                <u>
                  <Icon name="ok" />
                </u>
                <b style={{ fontSize: 30 }}>{code}</b>
              </button>
            );
          })}
        </div>
        <div style={{ display: 'grid', gap: 8, marginTop: 18 }}>
          {problem && (
            <div role="alert">
              <Notice icon="warn">{problem}</Notice>
            </div>
          )}
          <Button variant="delivered" disabled={busy || !chosen.length} onClick={confirm}>
            {busy ? 'Đang lưu' : many ? `Xác nhận giao ${chosen.length} đơn` : 'Xác nhận đã giao'}
          </Button>
          <Button variant="text" disabled={busy} onClick={() => showInstead('chi-tiet')}>
            Chưa giao
          </Button>
        </div>
      </section>
    </div>
  );
}
