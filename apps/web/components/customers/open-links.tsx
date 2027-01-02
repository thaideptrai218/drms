'use client';

import { resolveLinksResultSchema } from '@drms/shared';
import { useEffect, useState } from 'react';
import { Icon } from '@/components/ui/icon';
import { apiCall, errorMessage } from '@/lib/api-client';

interface OpenLinksProps {
  /** Links still waiting when the work starts. */
  waiting: number;
  onDone?: () => void;
}

/**
 * Opens the waiting Google Maps links, a few per request. The server remembers the rest, so
 * closing the screen or losing the network only pauses the work.
 */
export function OpenLinks({ waiting, onDone }: OpenLinksProps) {
  const [remaining, setRemaining] = useState(waiting);
  const [failed, setFailed] = useState(0);
  const [problem, setProblem] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    async function run() {
      let left = Infinity;
      while (left > 0 && !abort.signal.aborted) {
        const step = await apiCall('/customers/links/open', resolveLinksResultSchema, { method: 'POST', signal: abort.signal });
        if (abort.signal.aborted) return;
        left = step.remaining;
        setRemaining(left);
        setFailed((total) => total + step.failed + step.conflicts);
      }
      if (!abort.signal.aborted) onDone?.();
    }
    run().catch((error: unknown) => {
      if (!abort.signal.aborted) setProblem(errorMessage(error));
    });
    return () => abort.abort();
    // `onDone` may be a new function on every render and must not restart the work.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const done = Math.max(0, waiting - remaining);
  if (problem) {
    return (
      <div className="tip" role="alert">
        <Icon name="warn" />
        <span>
          {problem} Còn {remaining} vị trí.{' '}
          <button
            type="button"
            className="lk"
            onClick={() => {
              setProblem('');
              setAttempt((n) => n + 1);
            }}
          >
            Lấy tiếp
          </button>
        </span>
      </div>
    );
  }
  return (
    <div className={remaining ? 'tip' : 'tip ok'} role="status">
      <Icon name={remaining ? 'wait' : 'ok'} />
      <span className="g">
        {remaining ? `Đang lấy tọa độ ${done}/${waiting}. Giữ màn hình này mở.` : `Đã xem xong ${waiting} vị trí.`}
        {!remaining && failed > 0 && ` ${failed} vị trí cần xem lại trong Sổ khách.`}
        {remaining > 0 && <progress className="bar" max={waiting} value={done} aria-label="Đang lấy tọa độ" />}
      </span>
    </div>
  );
}
