'use client';

import { type ColumnMapping, type MissingColumnsError, normalizeName, type SheetField } from '@drms/shared';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';

/** No header can be called this, because headers are trimmed. */
const NONE = ' ';

interface ColumnMatcherProps {
  fileName: string;
  missing: MissingColumnsError;
  initial: ColumnMapping;
  busy: boolean;
  onBack: () => void;
  onDone: (mapping: ColumnMapping) => void;
}

/** For files that do not come from KiotViet: a person says which column holds what. */
export function ColumnMatcher({ fileName, missing: { message, headers, fields }, initial, busy, onBack, onDone }: ColumnMatcherProps) {
  const known = (name: string | null | undefined) => headers.find((header) => name && normalizeName(header) === normalizeName(name));
  const guess = ({ key, label }: SheetField) => known(label) ?? known(initial[key]) ?? (initial[key] === null ? NONE : '');
  const [chosen, setChosen] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((field) => [field.key, guess(field)])));
  const open = fields.filter(({ key, need }) => need !== 'optional' && (!chosen[key] || (need === 'always' && chosen[key] === NONE)));
  const sorted = [...fields].sort((a, b) => Number(a.need === 'optional') - Number(b.need === 'optional'));
  const mapping = () => Object.fromEntries(Object.entries(chosen).flatMap(([key, name]) => (name ? [[key, name === NONE ? null : name]] : [])));
  return (
    <>
      <ScreenHeader title="Ghép cột" subtitle={fileName} onBack={onBack} />
      <div className="scroll pad">
        <div className="stack">
          <Notice icon="warn">{message} Chọn cột tương ứng trong file của bạn. Lần sau app tự nhớ.</Notice>
          {sorted.map(({ key, label, need }) => (
            <label key={key} className="fld">
              <span>
                {label}
                {need === 'optional' && ' (không bắt buộc)'}
              </span>
              <select value={chosen[key]} onChange={(event) => setChosen({ ...chosen, [key]: event.target.value })}>
                <option value="">{need === 'optional' ? 'Bỏ qua' : 'Chọn cột'}</option>
                {need === 'answer' && <option value={NONE}>File không có cột này</option>}
                {headers.map((header) => (
                  <option key={header}>{header}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </div>
      <div className="dock">
        <Button disabled={busy || open.length > 0} onClick={() => onDone(mapping())}>
          {open.length ? `Còn ${open.length} cột chưa chọn` : 'Xem trước'}
        </Button>
      </div>
    </>
  );
}
