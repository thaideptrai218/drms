'use client';

import { useState } from 'react';

const remembered = new Map<string, unknown>();

/** State that survives leaving the screen, so coming back from a record shows the same list. */
export function useRemembered<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => (remembered.has(key) ? (remembered.get(key) as T) : initial));
  const set = (next: T) => {
    remembered.set(key, next);
    setValue(next);
  };
  return [value, set] as const;
}
