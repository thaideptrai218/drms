'use client';

import { ENERGY, ENERGY_TYPES, type EnergyType, type Vehicle, vehicleInputSchema, vehicleSchema } from '@drms/shared';
import { Choice, Switch } from '@/components/form/choice';
import { Field } from '@/components/form/field';
import { FormScreen } from '@/components/form/form-screen';
import { RecordEditor } from '@/components/settings/record-editor';
import { parseDecimal, parseMoney, showDecimal, showMoney } from '@/lib/parse-number';
import { useForm } from '@/lib/use-form';

const schema = vehicleSchema.array();
const LIST = '/cai-dat/xe';
const ENERGY_OPTIONS = ENERGY_TYPES.map((value) => ({ value, label: ENERGY[value].label }));

export default function VehiclePage() {
  return (
    <RecordEditor path={LIST} api="/vehicles" schema={schema} title="Xe">
      {(props) => <VehicleForm {...props} />}
    </RecordEditor>
  );
}

interface VehicleFormProps {
  item: Vehicle | null;
  readOnly: boolean;
  save: (input: object) => Promise<void>;
}

function VehicleForm({ item, readOnly, save }: VehicleFormProps) {
  const { values, set, text, form } = useForm({
    initial: {
      plate: item?.plate ?? '',
      name: item?.name ?? '',
      energyType: item?.energyType ?? ('diesel' as EnergyType),
      consumptionPer100Km: showDecimal(item?.consumptionPer100Km ?? null),
      energyPriceVnd: showMoney(item?.energyPriceVnd ?? null),
      payloadKg: showMoney(item?.payloadKg ?? null),
      weightKg: showMoney(item?.weightKg ?? null),
      lengthM: showDecimal(item?.lengthM ?? null),
      widthM: showDecimal(item?.widthM ?? null),
      heightM: showDecimal(item?.heightM ?? null),
      active: item?.active ?? true,
    },
    schema: vehicleInputSchema,
    toInput: (input) => ({
      ...input,
      consumptionPer100Km: parseDecimal(input.consumptionPer100Km),
      energyPriceVnd: parseMoney(input.energyPriceVnd),
      payloadKg: parseMoney(input.payloadKg),
      weightKg: parseMoney(input.weightKg),
      lengthM: parseDecimal(input.lengthM),
      widthM: parseDecimal(input.widthM),
      heightM: parseDecimal(input.heightM),
    }),
    submit: save,
  });
  const { unit } = ENERGY[values.energyType];
  const number = { inputMode: 'decimal', autoComplete: 'off' } as const;
  return (
    <FormScreen title={item?.name ?? 'Thêm xe'} back={LIST} submitLabel="Lưu xe" form={form} readOnly={readOnly}>
      <Field {...text('name')} label="Tên xe" autoComplete="off" hint="Tên mọi người hay gọi" />
      <Field {...text('plate')} label="Biển số" autoComplete="off" autoCapitalize="characters" />
      <Choice label="Chạy bằng" value={values.energyType} options={ENERGY_OPTIONS} onValue={(value) => set('energyType', value)} />
      <div className="pair">
        <Field {...text('consumptionPer100Km')} {...number} label={`Số ${unit} mỗi 100 km`} />
        <Field {...text('energyPriceVnd')} {...number} label={`Giá 1 ${unit} (đồng)`} />
      </div>
      <p className="s mut" style={{ marginTop: -10 }}>Để trống nếu chưa biết. Khi trống, app không hiện tiền nhiên liệu.</p>
      <h2>Kích thước và tải trọng</h2>
      <div className="pair">
        <Field {...text('payloadKg')} {...number} label="Tải trọng (kg)" />
        <Field {...text('weightKg')} {...number} label="Xe nặng (kg)" />
        <Field {...text('lengthM')} {...number} label="Dài (m)" />
        <Field {...text('widthM')} {...number} label="Rộng (m)" />
        <Field {...text('heightM')} {...number} label="Cao (m)" />
      </div>
      <Switch label="Đang dùng" hint="Xe ngừng dùng không chọn được khi tạo chuyến" checked={values.active} onValue={(active) => set('active', active)} />
    </FormScreen>
  );
}
