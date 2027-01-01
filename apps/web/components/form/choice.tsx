'use client';

import { type KeyboardEvent, useRef } from 'react';
import { Icon } from '@/components/ui/icon';

interface ChoiceProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string; hint?: string }[];
  onValue: (value: T) => void;
  disabled?: boolean;
}

/** Pick one. Arrow keys move the choice, as in any radio group. */
export function Choice<T extends string>({ label, value, options, onValue, disabled }: ChoiceProps<T>) {
  const group = useRef<HTMLDivElement>(null);
  const move = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
    if (!step || disabled) return;
    event.preventDefault();
    const next = (options.findIndex((option) => option.value === value) + step + options.length) % options.length;
    onValue(options[next]!.value);
    (group.current?.children[next] as HTMLElement | undefined)?.focus();
  };
  return (
    <fieldset className="picks" disabled={disabled}>
      <legend>{label}</legend>
      <div className="picks" ref={group} role="radiogroup" aria-label={label} onKeyDown={move}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            className="pick"
            aria-checked={option.value === value}
            tabIndex={option.value === value ? 0 : -1}
            onClick={() => onValue(option.value)}
          >
            <PickMark title={option.label} hint={option.hint} />
          </button>
        ))}
      </div>
    </fieldset>
  );
}

interface SwitchProps {
  label: string;
  hint?: string;
  checked: boolean;
  onValue: (checked: boolean) => void;
  disabled?: boolean;
}

export function Switch({ label, hint, checked, onValue, disabled }: SwitchProps) {
  return (
    <button type="button" role="checkbox" className="pick" aria-checked={checked} disabled={disabled} onClick={() => onValue(!checked)}>
      <PickMark title={label} hint={hint} />
    </button>
  );
}

function PickMark({ title, hint }: { title: string; hint?: string }) {
  return (
    <>
      <u>
        <Icon name="ok" />
      </u>
      <span className="g">
        <b style={{ fontWeight: 600, fontSize: 18 }}>{title}</b>
        {hint && <span className="s mut" style={{ display: 'block' }}>{hint}</span>}
      </span>
    </>
  );
}
