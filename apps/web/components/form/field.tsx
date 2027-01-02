'use client';

import { type InputHTMLAttributes, type ReactNode, useId, useState } from 'react';
import { Icon } from '@/components/ui/icon';

interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  label: string;
  value: string;
  onValue: (value: string) => void;
  error?: string;
  hint?: ReactNode;
  /** Several lines of text. */
  rows?: number;
}

export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <div className="err" id={id} role="alert">
      <Icon name="warn" />
      {children}
    </div>
  );
}

export function Field({ label, value, onValue, error, hint, rows, type = 'text', ...input }: FieldProps) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const secret = type === 'password';
  const shared = {
    id,
    value,
    'aria-invalid': Boolean(error),
    'aria-describedby': error ? `${id}-error` : hint ? `${id}-hint` : undefined,
  };
  const control = <input {...input} {...shared} type={secret && shown ? 'text' : type} onChange={(event) => onValue(event.target.value)} />;
  return (
    <div className="fld">
      <span>
        <label htmlFor={id}>{label}</label>
      </span>
      {rows ? (
        <textarea {...shared} name={input.name} placeholder={input.placeholder} rows={rows} onChange={(event) => onValue(event.target.value)} />
      ) : secret ? (
        <div className="pw">
          {control}
          <button type="button" aria-pressed={shown} aria-label={`Hiện ${label.toLowerCase()}`} onClick={() => setShown(!shown)}>
            {shown ? 'Ẩn' : 'Hiện'}
          </button>
        </div>
      ) : (
        control
      )}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
      {hint && !error && <small id={`${id}-hint`}>{hint}</small>}
    </div>
  );
}
