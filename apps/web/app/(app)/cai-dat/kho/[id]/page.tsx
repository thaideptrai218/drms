'use client';

import { parseCoordinates, type Warehouse, warehouseInputSchema, warehouseSchema } from '@drms/shared';
import { Switch } from '@/components/form/choice';
import { CoordinatesField } from '@/components/form/coordinates-field';
import { Field } from '@/components/form/field';
import { FormScreen } from '@/components/form/form-screen';
import { RecordEditor } from '@/components/settings/record-editor';
import { useForm } from '@/lib/use-form';

const schema = warehouseSchema.array();
const LIST = '/cai-dat/kho';

export default function WarehousePage() {
  return (
    <RecordEditor path={LIST} api="/warehouses" schema={schema} title="Kho">
      {(props) => <WarehouseForm {...props} />}
    </RecordEditor>
  );
}

interface WarehouseFormProps {
  item: Warehouse | null;
  readOnly: boolean;
  save: (input: object) => Promise<void>;
}

/** Text that cannot be read must stop the save instead of silently becoming "no location". */
const readLocation = (text: string) => (text.trim() ? (parseCoordinates(text) ?? text) : null);

function WarehouseForm({ item, readOnly, save }: WarehouseFormProps) {
  const { values, errors, set, text, form } = useForm({
    initial: {
      code: item?.code ?? '',
      name: item?.name ?? '',
      address: item?.address ?? '',
      location: item?.location ? `${item.location.lat}, ${item.location.lng}` : '',
      active: item?.active ?? true,
    },
    schema: warehouseInputSchema,
    toInput: (input) => ({ ...input, location: readLocation(input.location) }),
    submit: save,
  });
  return (
    <FormScreen title={item?.name ?? 'Thêm kho'} back={LIST} submitLabel="Lưu kho" form={form} readOnly={readOnly}>
      <Field {...text('name')} label="Tên kho" autoComplete="off" />
      <Field {...text('code')} label="Mã kho" autoComplete="off" autoCapitalize="characters" />
      <Field {...text('address')} label="Địa chỉ" autoComplete="off" />
      <CoordinatesField
        {...text('location')}
        readOnly={readOnly}
        error={errors.location && 'Chưa đọc được tọa độ. Dán hai số, ví dụ 20.8245, 105.3391.'}
      />
      <Switch
        label="Đang dùng"
        hint={item?.active ? 'Muốn đổi kho thì mở kho kia rồi chọn Đang dùng' : 'Mỗi lúc chỉ dùng một kho. Chọn kho này thì kho kia tự ngừng.'}
        disabled={item?.active}
        checked={values.active}
        onValue={(active) => set('active', active)}
      />
    </FormScreen>
  );
}
