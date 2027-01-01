'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from './icon';

interface SearchBoxProps {
  label: string;
  placeholder: string;
  initial: string;
  /** Called shortly after the typing stops. */
  onSearch: (text: string) => void;
}

export function SearchBox({ label, placeholder, initial, onSearch }: SearchBoxProps) {
  const [text, setText] = useState(initial);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const change = (next: string, wait = 250) => {
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onSearch(next.trim()), wait);
  };
  return (
    <div className="srch" role="search">
      <Icon name="find" />
      <input
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        aria-label={label}
        placeholder={placeholder}
        value={text}
        onChange={(event) => change(event.target.value)}
      />
      {text && (
        <button type="button" className="ib" aria-label="Xóa chữ tìm" onClick={() => change('', 0)}>
          <Icon name="x" />
        </button>
      )}
    </div>
  );
}
