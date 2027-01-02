'use client';

import { useSyncExternalStore } from 'react';

const PARTS = ['chi-tiet', 'anh', 'xac-nhan', 'khong-giao', 'ca-tuyen', 'sua-thu-tu', 'cham-ban-do', 'hang-doi', 'xong-som', 'tinh-lai'] as const;
export type Part = (typeof PARTS)[number] | '';

const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('popstate', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('popstate', listener);
  };
}
const read = (): Part => PARTS.find((part) => `#${part}` === window.location.hash.split('/')[0]) ?? '';
const readStop = () => window.location.hash.split('/')[1] ?? '';

const go = (how: 'pushState' | 'replaceState', part: Part, stop?: string) => {
  window.history[how](null, '', `${window.location.pathname}${window.location.search}${part && `#${part}`}${stop ? `/${stop}` : ''}`);
  tell();
};
export const show = (part: Part, stop?: string) => go('pushState', part, stop);
/** For a step that should not come back with the back button. */
export const showInstead = (part: Part, stop?: string) => go('replaceState', part, stop);

/** Part of the driving page on screen. In the address, so that the phone's back button works and no screen needs a network. */
export const usePart = () => useSyncExternalStore(subscribe, read, () => '' as Part);
/** The stop that part is about, or nothing for the one in hand. */
export const usePartStop = () => useSyncExternalStore(subscribe, readStop, () => '');
