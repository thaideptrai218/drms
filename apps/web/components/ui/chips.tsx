'use client';

interface ChipsProps<T extends string> {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onValue: (value: T) => void;
}

/** Filters in one row that scrolls sideways. */
export function Chips<T extends string>({ label, value, options, onValue }: ChipsProps<T>) {
  return (
    <div className="chips sc" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" className="chip" aria-pressed={option.value === value} onClick={() => onValue(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}
