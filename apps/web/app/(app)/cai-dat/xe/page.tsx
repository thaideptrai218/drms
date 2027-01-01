'use client';

import { ENERGY, vehicleSchema } from '@drms/shared';
import { RecordList } from '@/components/settings/record-list';
import { showDecimal } from '@/lib/parse-number';

const schema = vehicleSchema.array();

export default function VehiclesPage() {
  return (
    <RecordList
      title="Xe"
      path="/cai-dat/xe"
      api="/vehicles"
      schema={schema}
      addLabel="Thêm xe"
      empty="Chưa có xe nào. Thêm xe để chọn khi tạo chuyến."
      row={({ name, plate, active, energyType, consumptionPer100Km }) => {
        const { label, unit } = ENERGY[energyType];
        const use = consumptionPer100Km === null ? label : `${label} ${showDecimal(consumptionPer100Km)} ${unit}/100 km`;
        return { title: name, detail: `${active ? '' : 'Ngừng dùng, '}${plate}, ${use}` };
      }}
    />
  );
}
