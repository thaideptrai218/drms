'use client';

import { regionSchema } from '@drms/shared';
import { RecordList } from '@/components/settings/record-list';

const schema = regionSchema.array();

export default function RegionsPage() {
  return (
    <RecordList
      title="Khu vực"
      path="/cai-dat/khu-vuc"
      api="/regions"
      schema={schema}
      addLabel="Thêm khu vực"
      empty="Chưa có khu vực nào. Thêm khu vực để gom hóa đơn theo hướng đi."
      row={({ name, aliases, active }) => ({
        title: name,
        detail: [!active && 'Ngừng dùng', aliases.length > 0 && `Còn gọi là ${aliases.join('; ')}`].filter(Boolean).join('. '),
      })}
    />
  );
}
