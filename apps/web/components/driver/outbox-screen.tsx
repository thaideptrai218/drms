'use client';

import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { KmStone } from '@/components/ui/km-stone';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { resultText } from '@/lib/format-result';
import type { Driving } from './use-driver';
import { showInstead } from './use-part';

const time = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });

/** What is only on this phone, and what an admin has to look at. */
export function OutboxScreen({ driving }: { driving: Driving }) {
  const { view, events, link } = driving;
  return (
    <>
      <ScreenHeader title="Đang lưu trên máy" subtitle="Có mạng, mở app là tự gửi" onBack={() => showInstead('')} />
      <div className="scroll pad">
        {view.waiting > 0 && (
          <div style={{ margin: '6px 0 18px' }}>
            <Notice icon="warn">Đừng đăng xuất hoặc xóa dữ liệu trình duyệt trước khi gửi xong.</Notice>
          </div>
        )}
        {!events.length && <Notice icon="ok">Đã gửi hết.</Notice>}
        <div className="list">
          {events.map(({ seq, event, state, message }) => {
            const stop = view.stops.find(({ invoices }) => invoices.some(({ id }) => id === event.invoiceId));
            const code = stop?.invoices.find(({ id }) => id === event.invoiceId)?.code;
            return (
              <div key={seq} className="tr">
                {stop && <KmStone tone={event.outcome === 'delivered' ? 'done' : 'muted'}>{view.numberOf(stop)}</KmStone>}
                <span className="g">
                  <h3>{stop?.name ?? 'Hóa đơn của chuyến khác'}</h3>
                  <span className="s mut num ln">
                    {code && `${code}. `}
                    {resultText(event)}, lúc {time.format(new Date(event.at))}
                    {!event.gps && ', không có GPS'}
                  </span>
                  <span className="s w row" style={{ gap: 6 }}>
                    <Icon name={state === 'waiting' ? 'wait' : 'warn'} />
                    {state === 'waiting' ? 'Chờ gửi' : state === 'review' ? 'Khác với kết quả đã có. Cả hai được giữ, quản trị sẽ xem lại.' : `Máy chủ không nhận: ${message} Báo cho kho.`}
                  </span>
                </span>
              </div>
            );
          })}
        </div>
      </div>
      {view.waiting > 0 && (
        <div className="dock">
          <Button disabled={link === 'sending'} onClick={driving.sync}>
            {link === 'sending' ? 'Đang gửi' : 'Gửi ngay'}
          </Button>
        </div>
      )}
    </>
  );
}
