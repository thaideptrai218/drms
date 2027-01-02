'use client';

import { FREE_REQUESTS, routingCapSchema, type RoutingUsage, routingUsageSchema, usageLevel } from '@drms/shared';
import { Field } from '@/components/form/field';
import { FormScreen } from '@/components/form/form-screen';
import { LoadState } from '@/components/ui/load-state';
import { Notice } from '@/components/ui/notice';
import { apiSend } from '@/lib/api-client';
import { useSession } from '@/lib/session';
import { useToast } from '@/lib/toast';
import { useForm } from '@/lib/use-form';
import { useResource } from '@/lib/use-resource';

const count = new Intl.NumberFormat('vi-VN');

/** How much of the free allowance of the road service is used this month, and where the app stops asking. */
export default function RoutingUsagePage() {
  const { data, error, retry, refresh } = useResource('/routing/usage', routingUsageSchema);
  if (!data) return <LoadState title="Lượt tính đường" back="/cai-dat" error={error} retry={retry} />;
  return <UsageForm key={data.cap} usage={data} refresh={refresh} />;
}

function UsageForm({ usage, refresh }: { usage: RoutingUsage; refresh: () => void }) {
  const { me } = useSession();
  const toast = useToast();
  const { text, form } = useForm({
    initial: { cap: String(usage.cap) },
    schema: routingCapSchema,
    toInput: ({ cap }) => ({ cap: cap.trim() ? Number(cap) : Number.NaN }),
    submit: async (input) => {
      if (input.cap === usage.cap) throw new Error('Chưa đổi gì.');
      await apiSend('PUT', '/routing/cap', input);
      toast('Đã lưu trần mới');
      refresh();
    },
  });
  const level = usageLevel(usage);
  const [year, month] = usage.month.split('-');
  const share = usage.cap ? Math.min(usage.requests / usage.cap, 1) : 1;
  return (
    <FormScreen title="Lượt tính đường" back="/cai-dat" submitLabel="Lưu trần" form={form} readOnly={me.role !== 'admin'}>
      {!usage.ready && <Notice icon="warn">Máy chủ chưa có key VIETMAP nên chưa tính đường được. Tự xếp thứ tự thì vẫn dùng bình thường.</Notice>}
      <section>
        <p className="num" style={{ lineHeight: 1.1 }}>
          <b style={{ fontSize: 44 }}>{count.format(usage.requests)}</b> trên {count.format(usage.cap)} giao dịch
        </p>
        <div aria-hidden style={{ height: 10, borderRadius: 5, background: '#fff', overflow: 'hidden', margin: '12px 0' }}>
          <div style={{ width: `${share * 100}%`, height: '100%', background: level >= 80 ? 'var(--warn-i)' : 'var(--go)' }} />
        </div>
        <p className="s mut">
          Tháng {Number(month)}/{year}. Xếp tự động tốn khoảng 1 giao dịch cho mỗi khách. Tính lại một thứ tự có sẵn tốn ít hơn 4 đến 5 lần.
        </p>
      </section>
      {level === 100 && <Notice icon="warn">Đã chạm trần. App không tính đường nữa cho tới tháng sau hoặc khi nâng trần.</Notice>}
      {level > 0 && level < 100 && <Notice icon="warn">Đã dùng từ {level}% số giao dịch của tháng trở lên.</Notice>}
      <Field
        {...text('cap')}
        label="Dừng ở bao nhiêu giao dịch mỗi tháng"
        inputMode="numeric"
        hint={`VIETMAP tặng ${count.format(FREE_REQUESTS)} giao dịch, nên app không cho đặt cao hơn. Xem số còn lại trong trang quản lý của VIETMAP. Xem bản đồ tính riêng, không có trong số này.`}
      />
    </FormScreen>
  );
}
