'use client';

import { normalizeName, provinceSchema } from '@drms/shared';
import type { ComponentProps } from 'react';
import { ComboField } from '@/components/form/combo-field';
import { useResource } from '@/lib/use-resource';

const schema = provinceSchema.array();
type Text = Pick<ComponentProps<typeof ComboField>, 'value' | 'onValue' | 'error'>;

/** Province and ward. Both are chosen from a list, and both may be anything, because old addresses still go around. */
export function PlaceFields({ area, ward }: { area: Text; ward: Text }) {
  const { data = [] } = useResource('/places', schema);
  const typed = normalizeName(area.value);
  const province = data.find(({ name }) => typed && normalizeName(name).endsWith(typed));
  return (
    <>
      <ComboField {...area} label="Tỉnh, thành phố" options={data.map(({ name }) => ({ name, near: '' }))} />
      <ComboField {...ward} label="Phường, xã" options={province?.wards ?? []} hint={province ? 'Khu vực giao tự nhận theo phường, xã.' : 'Chọn tỉnh trước để có danh sách phường, xã.'} />
    </>
  );
}
