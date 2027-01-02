'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Button } from './button';
import { Chips } from './chips';
import { Icon } from './icon';
import { Notice } from './notice';

type Values = Record<string, string>;

interface FilterGroup<T extends string> {
  label: string;
  options: readonly { value: T; label: string; count?: number }[];
  /** For values that are not among the options. */
  custom?: {
    input: (value: T, onValue: (value: T) => void) => ReactNode;
    describe: (value: T) => string;
    /** Says why a value cannot be applied. */
    problem: (value: T) => string | undefined;
  };
}

export type FilterGroups<V extends Values> = { [Key in keyof V]: FilterGroup<V[Key]> };

interface FilterProps<V extends Values> {
  groups: FilterGroups<V>;
  values: V;
  /** What the list shows when nobody filtered anything. */
  defaults: V;
  onApply: (values: V) => void;
}

const changedKeys = <V extends Values>({ values, defaults }: Pick<FilterProps<V>, 'values' | 'defaults'>) =>
  (Object.keys(defaults) as (keyof V & string)[]).filter((key) => values[key] !== defaults[key]);

/** The button beside the search box. It is filled while a filter is on. */
export function FilterButton<V extends Values>(props: FilterProps<V>) {
  const [open, setOpen] = useState(false);
  const on = changedKeys(props).length > 0;
  return (
    <>
      <button type="button" className={on ? 'fbtn on' : 'fbtn'} aria-haspopup="dialog" aria-label={on ? 'Bộ lọc, đang lọc' : 'Bộ lọc'} onClick={() => setOpen(true)}>
        <Icon name="filter" />
      </button>
      {open && <FilterSheet {...props} onClose={() => setOpen(false)} />}
    </>
  );
}

/** What is filtered now, each with a cross to drop it. Takes no room when nothing is. */
export function AppliedFilters<V extends Values>(props: FilterProps<V>) {
  const { groups, values, defaults, onApply } = props;
  const changed = changedKeys(props);
  if (!changed.length) return null;
  return (
    <div className="chips" role="group" aria-label="Đang lọc">
      {changed.map((key) => {
        const label = groups[key].options.find(({ value }) => value === values[key])?.label ?? groups[key].custom?.describe(values[key]) ?? values[key];
        return (
          <button key={key} type="button" className="chip applied" aria-label={`Bỏ lọc ${label}`} onClick={() => onApply({ ...values, [key]: defaults[key] })}>
            {label}
            <Icon name="x" />
          </button>
        );
      })}
    </div>
  );
}

/** Rises from the bottom, within reach of the thumb. Nothing changes until "Áp dụng". */
function FilterSheet<V extends Values>({ groups, values, defaults, onApply, onClose }: FilterProps<V> & { onClose: () => void }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(values);
  useEffect(() => {
    // The browser keeps the focus inside, and closes it with Escape or the back gesture.
    if (!sheet.current!.open) sheet.current!.showModal();
  }, []);
  const close = () => sheet.current!.close();
  const keys = Object.keys(groups) as (keyof V & string)[];
  const problemOf = (key: keyof V & string) => groups[key].custom?.problem(draft[key]);
  return (
    // The parts cover the whole sheet, so a tap on the dialog itself is a tap beside it.
    <dialog ref={sheet} className="fsheet" aria-label="Bộ lọc" onClose={onClose} onClick={(event) => event.target === sheet.current && close()}>
      <div className="row sp fhead">
        <h2>Bộ lọc</h2>
        <button type="button" className="ib" aria-label="Đóng bộ lọc" onClick={close}>
          <Icon name="x" />
        </button>
      </div>
      <div className="fbody">
        {keys.map((key) => (
          <section key={key}>
            <h3>{groups[key].label}</h3>
            <Chips
              label={groups[key].label}
              value={draft[key]}
              onValue={(value) => setDraft({ ...draft, [key]: value })}
              options={groups[key].options.map(({ value, label, count }) => ({ value, label: count === undefined ? label : `${label} ${count}` }))}
            />
            {groups[key].custom?.input(draft[key], (value) => setDraft({ ...draft, [key]: value }))}
            {problemOf(key) && (
              <div role="alert" style={{ marginTop: 12 }}>
                <Notice icon="warn">{problemOf(key)}</Notice>
              </div>
            )}
          </section>
        ))}
      </div>
      <div className="dock ffoot">
        <Button variant="outline" disabled={!changedKeys({ values: draft, defaults }).length} onClick={() => setDraft(defaults)}>
          Đặt lại
        </Button>
        <Button
          disabled={keys.some(problemOf)}
          onClick={() => {
            onApply(draft);
            close();
          }}
        >
          Áp dụng
        </Button>
      </div>
    </dialog>
  );
}
