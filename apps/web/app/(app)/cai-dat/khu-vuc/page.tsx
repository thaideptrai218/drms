'use client';

import { regionSchema, WEEKDAYS } from '@drms/shared';
import { RecordList } from '@/components/settings/record-list';

const schema = regionSchema.array();

export default function RegionsPage() {
  return (
    <RecordList
      title="Khu vực"
      path="/cai-dat/khu-vuc"
      api="/regions"
      schema={schema}
      empty="Chưa có khu vực nào. Khu vực tự có khi thêm hoặc nhập khách có địa chỉ."
      row={({ name, weekdays, active }) => ({
        title: name,
        detail: [!active && 'Ngừng dùng', weekdays.length > 0 && `Giao ${weekdays.map((day) => WEEKDAYS[day - 1]).join(', ')}`].filter(Boolean).join('. '),
      })}
    />
  );
}
