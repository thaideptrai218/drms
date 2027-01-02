'use client';

import { Icon } from '@/components/ui/icon';
import type { Driving } from './use-driver';
import { show } from './use-part';

/** Always says how much is only on this phone: an iPhone sends nothing while the app is closed. */
export function LinkBar({ driving: { view, link, events } }: { driving: Driving }) {
  const review = events.filter(({ state }) => state !== 'waiting').length;
  if (link === 'signed-out') {
    return (
      // A page of its own: signing in needs the newest version of the app.
       
      <a className="warnbar" href="/dang-nhap?tai-xe">
        <Icon name="lock" />
        <span className="g">Hết phiên đăng nhập. {view.waiting > 0 && `${view.waiting} kết quả lưu trên máy. `}Đăng nhập lại để gửi.</span>
        <Icon name="next" />
      </a>
    );
  }
  if (!view.waiting && !review) return null;
  return (
    <button type="button" className="warnbar" onClick={() => show('hang-doi')}>
      <Icon name={view.waiting ? 'wait' : 'warn'} />
      <span className="g">
        {!view.waiting ? `Kho cần xem lại ${review} kết quả` : link === 'sending' ? `Đang gửi ${view.waiting} kết quả` : `Chưa gửi được. ${view.waiting} kết quả lưu trên máy`}
      </span>
      <Icon name="next" />
    </button>
  );
}
