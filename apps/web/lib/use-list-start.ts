import { useEffect, useRef } from 'react';

/**
 * For a list below a sticky `.finder`. Whenever `shown` changes, a list that was scrolled away goes
 * back to its first row, so that the best matches and new messages are not hidden above.
 */
export function useListStart(shown: string) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const finder = list.current?.previousElementSibling;
    const scroller = list.current?.parentElement;
    if (!list.current || !finder || !scroller) return;
    const hidden = finder.getBoundingClientRect().bottom - list.current.getBoundingClientRect().top;
    if (hidden > 0) scroller.scrollTop -= hidden;
  }, [shown]);
  return list;
}
