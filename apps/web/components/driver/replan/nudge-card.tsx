import { Notice } from '@/components/ui/notice';
import type { Nudge } from '@/lib/offline/db';
import type { Driving } from '../use-driver';
import { show } from '../use-part';

const WHY: Record<Nudge, string> = {
  first: 'Bạn vừa đổi khách đi trước. Tính lại các điểm sau?',
  order: 'Bạn vừa ghé khác thứ tự. Tính lại các điểm còn lại?',
  added: 'Chuyến có thêm điểm. Tính lại đường?',
  again: 'Khách giao lại đang nằm cuối tuyến. Tính lại để ghé lúc tiện đường?',
  away: 'Bạn đang ở xa đường dự kiến. Tính lại từ đây?',
  left: 'Đã bớt điểm. Tính lại đường cho phần còn lại?',
  sketch: 'Đang đi theo thứ tự tạm tính. Có mạng rồi, tính lại theo đường thật?',
  depot: 'Đang ghé kho lấy hàng. Lấy xong thì tính lại từ kho.',
};

/** Asks once after something changed. Somebody who follows the order never sees it. */
export function NudgeCard({ driving }: { driving: Driving }) {
  const { nudge, remaining } = driving.view;
  if (!nudge || (remaining.length < 2 && nudge !== 'depot') || (nudge === 'sketch' && driving.link !== 'ok')) return null;
  return (
    <div style={{ paddingBottom: 14 }}>
      <Notice icon="road">
        {WHY[nudge]}
        <span className="row">
          <button type="button" className="lk" onClick={() => show('tinh-lai')}>
            Tính lại
          </button>
          <button type="button" className="lk" onClick={() => void driving.remind(null)}>
            Không cần
          </button>
        </span>
      </Notice>
    </div>
  );
}
