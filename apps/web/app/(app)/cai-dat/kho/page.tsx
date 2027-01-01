'use client';

import { warehouseSchema } from '@drms/shared';
import { RecordList } from '@/components/settings/record-list';

const schema = warehouseSchema.array();

export default function WarehousesPage() {
  return (
    <RecordList
      title="Kho"
      path="/cai-dat/kho"
      api="/warehouses"
      schema={schema}
      addLabel="Thêm kho"
      empty="Chưa có kho. Thêm kho để biết nơi xe xuất phát và quay về."
      row={({ name, address, active, location }) => ({
        title: name,
        detail: active ? address : `Ngừng dùng, ${address}`,
        warning: location ? undefined : 'Chưa có tọa độ',
      })}
    />
  );
}
