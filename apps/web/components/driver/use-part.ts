'use client';

import { useSyncExternalStore } from 'react';

const PARTS = ['xac-nhan', 'khong-giao', 'ca-tuyen', 'sua-thu-tu', 'hang-doi', 'xong-som', 'tinh-lai', 'de-hom-khac', 've-truoc-gio', 'ghe-lai-sau'] as const;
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
const read = (): Part => PARTS.find((part) => `#${part}` === window.location.hash) ?? '';

const go = (how: 'pushState' | 'replaceState', part: Part) => {
  window.history[how](null, '', `${window.location.pathname}${window.location.search}${part && `#${part}`}`);
  tell();
};
export const show = (part: Part) => go('pushState', part);
/** For a step that should not come back with the back button. */
export const showInstead = (part: Part) => go('replaceState', part);

/** Part of the driving page on screen. In the address, so that the phone's back button works and no screen needs a network. */
export const usePart = () => useSyncExternalStore(subscribe, read, () => '' as Part);
