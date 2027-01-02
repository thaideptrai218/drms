'use client';

interface ChipsProps<T extends string> {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onValue: (value: T) => void;
}

/** Pick one of a few short answers. */
export function Chips<T extends string>({ label, value, options, onValue }: ChipsProps<T>) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map((option) => (
        // Two answers can mean the same: on the first of a month, today is the whole month.
        <button key={option.label}type="button" className="chip" aria-pressed={option.value === value} onClick={() => onValue(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}
