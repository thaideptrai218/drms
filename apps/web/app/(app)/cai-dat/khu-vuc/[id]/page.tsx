'use client';

import { type Region, regionInputSchema, regionSchema, WEEKDAYS } from '@drms/shared';
import { Switch } from '@/components/form/choice';
import { Field } from '@/components/form/field';
import { FormScreen } from '@/components/form/form-screen';
import { RecordEditor } from '@/components/settings/record-editor';
import { useForm } from '@/lib/use-form';

const schema = regionSchema.array();
const LIST = '/cai-dat/khu-vuc';

export default function RegionPage() {
  return (
    <RecordEditor path={LIST} api="/regions" schema={schema} title="Khu vực">
      {(props) => <RegionForm {...props} />}
    </RecordEditor>
  );
}

interface RegionFormProps {
  item: Region | null;
  readOnly: boolean;
  save: (input: object) => Promise<void>;
}

function RegionForm({ item, readOnly, save }: RegionFormProps) {
  const { values, set, text, form } = useForm({
    initial: { name: item?.name ?? '', aliases: item?.aliases.join('\n') ?? '', weekdays: item?.weekdays ?? [], active: item?.active ?? true },
    schema: regionInputSchema,
    toInput: (input) => ({ ...input, aliases: input.aliases.split('\n').filter((line) => line.trim()) }),
    submit: save,
  });
  return (
    <FormScreen title={item?.name ?? 'Thêm khu vực'} back={LIST} submitLabel="Lưu khu vực" form={form} readOnly={readOnly}>
      <Field {...text('name')} label="Tên khu vực" autoComplete="off" hint="Tên ngắn, hiện trong tên chuyến. Ví dụ: Tân Lạc" />
      <Field
        {...text('aliases')}
        label="Tên trong KiotViet (không bắt buộc)"
        rows={4}
        hint="Chép từ cột Khu vực, mỗi dòng một tên. Chữ hoa, dấu và khoảng trắng khác nhau vẫn nhận ra."
      />
      <fieldset className="picks">
        <legend>Giao vào các thứ (không bắt buộc)</legend>
        <div className="chips">
          {WEEKDAYS.map((label, i) => {
            const on = values.weekdays.includes(i + 1);
            const next = on ? values.weekdays.filter((day) => day !== i + 1) : [...values.weekdays, i + 1];
            return (
              <button key={label} type="button" className="chip" aria-pressed={on} onClick={() => set('weekdays', next)}>
                {label}
              </button>
            );
          })}
        </div>
      </fieldset>
      <Switch label="Đang dùng" checked={values.active} onValue={(active) => set('active', active)} />
    </FormScreen>
  );
}
