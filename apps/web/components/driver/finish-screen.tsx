'use client';

import { navigationUrl } from '@drms/shared';
import { useState } from 'react';
import { ResultLine } from '@/components/history/result-line';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { KmStone } from '@/components/ui/km-stone';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { openInvoices } from '@/lib/offline/driver-view';
import { LinkBar } from './link-bar';
import { type Driving, messageOf } from './use-driver';
import { show, showInstead } from './use-part';

/** The way home and the end of the trip. Also for going home early, which then lists what is left. */
export function FinishScreen({ driving }: { driving: Driving }) {
  const { view } = driving;
  const { trip, stops, results, count, remaining, numberOf } = view;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const open = remaining.flatMap((stop) => openInvoices(stop, results)).map(({ id }) => id);
  const back = stops.flatMap((stop) => stop.invoices.filter(({ id }) => results[id]?.outcome !== 'delivered').map((invoice) => ({ ...invoice, stop })));

  async function finish() {
    setBusy(true);
    setProblem('');
    try {
      await driving.complete(open);
    } catch (error) {
      setProblem(messageOf(error));
      setBusy(false);
      driving.sync();
    }
  }
  return (
    <>
      <LinkBar driving={driving} />
      <ScreenHeader
        title={open.length ? 'Kết thúc chuyến' : 'Giờ quay về kho'}
        over={open.length ? `Còn ${open.length} đơn chưa giao` : `Đã xử lý cả ${count.total} đơn`}
        onBack={open.length ? () => showInstead('') : undefined}
        action={
          !open.length && (
            <button type="button" className="lk" onClick={() => show('ca-tuyen')}>
              Cả tuyến
            </button>
          )
        }
      />
      <div className="scroll pad" style={{ paddingBottom: 20 }}>
        <section className="sheet" style={{ borderRadius: 16 }}>
          <p className="num" style={{ lineHeight: 1 }}>
            <b style={{ fontSize: 84, color: 'var(--done)' }}>{count.delivered}</b>
            <span style={{ fontSize: 24 }}> đơn đã giao</span>
          </p>
        </section>
        {back.length > 0 && (
          <>
            <h2 style={{ margin: '24px 0 10px' }}>{back.length} đơn mang về kho</h2>
            <p className="mut" style={{ margin: '-4px 0 10px' }}>
              Kết thúc chuyến thì hóa đơn chưa giao về lại mục Chờ giao. Hóa đơn để hôm khác đã ở chuyến hoặc ngày bạn chọn.
            </p>
            <div className="list" style={{ borderRadius: 16 }}>
              {back.map(({ id, code, stop }) => (
                <div key={id} className="tr">
                  <KmStone tone="muted">{numberOf(stop)}</KmStone>
                  <span className="g">
                    <h3>{stop.name}</h3>
                    <span className="s mut num ln">{code}</span>
                    {results[id] ? <ResultLine result={results[id]} /> : <span className="s w ln">Chưa giao</span>}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      <div className="dock">
        {problem && (
          <div role="alert">
            <Notice icon="warn">{problem}</Notice>
          </div>
        )}
        <a className="b go" href={navigationUrl(trip.depot.location)} target="_blank" rel="noreferrer">
          <Icon name="nav" />
          Chỉ đường về kho
        </a>
        <Button variant="outline" disabled={busy || view.waiting > 0} onClick={finish}>
          {busy ? 'Đang kết thúc' : view.waiting ? `Chờ gửi ${view.waiting} kết quả rồi mới kết thúc` : 'Đã về kho, kết thúc chuyến'}
        </Button>
      </div>
    </>
  );
}
