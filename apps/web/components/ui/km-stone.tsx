import type { ReactNode } from 'react';

const TONE = { next: '', done: 'd', current: 'h', muted: 'x', depot: 'k' } as const;

interface KmStoneProps {
  children: ReactNode;
  /** `current` is red and reserved for the stop being driven to. */
  tone?: keyof typeof TONE;
  big?: boolean;
}

/** Kilometre stone: the only marker for a delivery stop, in lists and on maps. */
export function KmStone({ children, tone = 'next', big = false }: KmStoneProps) {
  return <span className={`km ${TONE[tone]}${big ? ' big' : ''}`}>{children}</span>;
}
