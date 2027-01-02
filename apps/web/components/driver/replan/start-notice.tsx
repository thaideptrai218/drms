import { Notice } from '@/components/ui/notice';
import type { useStart } from './use-replan';

/** Says that the position is being looked for, or asks whether a poor one will do. */
export function StartNotice({ start, unsure }: ReturnType<typeof useStart>) {
  if (start) return null;
  if (!unsure) return <Notice icon="wait">Đang lấy vị trí của bạn.</Notice>;
  return (
    <Notice icon="warn">
      Vị trí chỉ đúng trong khoảng {Math.round(unsure.accuracyM / 100) * 100} m.
      <span className="row">
        <button type="button" className="lk" onClick={() => unsure.answer(true)}>
          Cứ dùng vị trí này
        </button>
        <button type="button" className="lk" onClick={() => unsure.answer(false)}>
          Tính từ khách vừa ghé
        </button>
      </span>
    </Notice>
  );
}
