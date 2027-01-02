'use client';

import { normalizeName, provinceSchema } from '@drms/shared';
import { type ComponentProps, useState } from 'react';
import { Field } from '@/components/form/field';
import { useResource } from '@/lib/use-resource';

const schema = provinceSchema.array();
type Text = Pick<ComponentProps<typeof Field>, 'value' | 'onValue' | 'error'>;

/** Province and ward. Both are suggested while typing, and both may be anything, because old addresses still go around. */
export function PlaceFields({ area, ward }: { area: Text; ward: Text }) {
  const { data = [] } = useResource('/places', schema);
  const typed = normalizeName(area.value);
  const province = data.find(({ name }) => typed && normalizeName(name).endsWith(typed));
  return (
    <>
      <SuggestField {...area} label="Tỉnh, thành phố" options={data.map(({ name }) => ({ name, near: '' }))} />
      <SuggestField {...ward} label="Phường, xã" options={province?.wards ?? []} hint="Khu vực giao tự nhận theo phường, xã." />
    </>
  );
}

const SHOWN = 5;
interface SuggestFieldProps extends Text {
  label: string;
  hint?: string;
  options: { name: string; near: string }[];
}

function SuggestField({ options, ...field }: SuggestFieldProps) {
  const [typing, setTyping] = useState(false);
  const typed = normalizeName(field.value);
  const fits = typing && typed ? options.filter(({ name, near }) => normalizeName(`${name} ${near}`).includes(typed)) : [];
  return (
    <div>
      <Field
        {...field}
        autoComplete="off"
        onValue={(value) => {
          setTyping(true);
          field.onValue(value);
        }}
      />
      {fits.length > 0 && (
        <div className="chips" role="group" aria-label={`Gợi ý ${field.label.toLowerCase()}`} style={{ marginTop: 8 }}>
          {fits.slice(0, SHOWN).map(({ name, near }) => (
            <button
              key={name}
              type="button"
              className="chip"
              onClick={() => {
                setTyping(false);
                field.onValue(name);
              }}
            >
              {name}
              {near && !name.endsWith(near) && <span className="s mut ln">{near} cũ</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
