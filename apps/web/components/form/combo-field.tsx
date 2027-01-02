'use client';

import { normalizeName } from '@drms/shared';
import { type ComponentProps, type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { Icon } from '@/components/ui/icon';
import { Field } from './field';

export interface Option {
  name: string;
  /** Another word it is known by, shown below the name. */
  near: string;
}
interface ComboFieldProps extends Pick<ComponentProps<typeof Field>, 'label' | 'value' | 'onValue' | 'error' | 'hint'> {
  options: readonly Option[];
}

/** A list that opens below the field and gets shorter while typing. What is not in the list may be typed too. */
export function ComboField({ options, value, onValue, ...field }: ComboFieldProps) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1);
  const typed = normalizeName(value);
  // A field that already has its answer shows every other one as well.
  const all = !typed || options.some(({ name }) => name === value);
  const place = ({ name, near }: Option) => {
    const found = normalizeName(name).indexOf(typed);
    return found >= 0 ? found : normalizeName(near).includes(typed) ? 1_000 : -1;
  };
  const fits = all
    ? options
    : options
        .map((option) => ({ option, place: place(option) }))
        .filter((each) => each.place >= 0)
        .sort((a, b) => a.place - b.place)
        .map(({ option }) => option);
  const shown = open && fits.length > 0;

  useEffect(() => {
    // Makes room for the list above the keyboard of the phone. Only the form moves, never the frame around it.
    const form = box.current?.closest('.scroll');
    if (shown && form) form.scrollTop += box.current!.getBoundingClientRect().top - form.getBoundingClientRect().top - 12;
  }, [shown]);
  useEffect(() => {
    if (shown) box.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  }, [shown, at]);

  function choose({ name }: Option) {
    onValue(name);
    setOpen(false);
    setAt(-1);
  }
  function press(event: KeyboardEvent) {
    if (event.key === 'Escape' || event.key === 'Tab') return setOpen(false);
    if (event.key === 'Enter' && shown && fits[at]) {
      // Chooses and does not save the form.
      event.preventDefault();
      return choose(fits[at]);
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step || !fits.length) return;
    event.preventDefault();
    setOpen(true);
    setAt((at + step + fits.length) % fits.length);
  }

  return (
    <div ref={box} className="combo" onBlur={() => setOpen(false)}>
      <Field
        {...field}
        value={value}
        onValue={(next) => {
          onValue(next);
          setOpen(true);
          setAt(-1);
        }}
        role="combobox"
        aria-expanded={shown}
        aria-controls={id}
        aria-autocomplete="list"
        aria-activedescendant={shown && at >= 0 ? `${id}-${at}` : undefined}
        autoComplete="off"
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onKeyDown={press}
      />
      <span className="arrow">
        <Icon name="next" />
      </span>
      {shown && (
        <ul id={id} className="options" role="listbox" aria-label={field.label} onMouseDown={(event) => event.preventDefault()}>
          {fits.map((option, i) => (
            <li key={option.name} id={`${id}-${i}`} role="option" aria-selected={option.name === value} className={i === at ? 'on' : undefined} onClick={() => choose(option)}>
              {option.name}
              {option.near && !option.name.endsWith(option.near) && <span className="s mut ln">{option.near} cũ</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
