'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { KmStone } from '@/components/ui/km-stone';
import { waitForServer } from '@/lib/wait-for-server';

type Status = 'checking' | 'slow' | 'ok' | 'failed';
type Checks = { api: Status; db: Status };

const START: Checks = { api: 'checking', db: 'checking' };
const TEXT: Record<Status, string> = {
  checking: 'Đang kiểm tra',
  slow: 'Đang khởi động',
  ok: 'Sẵn sàng',
  failed: 'Chưa trả lời',
};
const STONE = { checking: 'muted', slow: 'muted', ok: 'done', failed: 'muted' } as const;

export function ServerStatus() {
  const [checks, setChecks] = useState(START);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    const check = async (key: keyof Checks, path: string) => {
      const set = (status: Status) => {
        if (!abort.signal.aborted) setChecks((current) => ({ ...current, [key]: status }));
      };
      const ok = await waitForServer(path, { signal: abort.signal, onSlow: () => set('slow') });
      set(ok ? 'ok' : 'failed');
      return ok;
    };
    void check('api', '/api/health').then((ok) => {
      if (ok) return check('db', '/api/health/db');
      if (!abort.signal.aborted) setChecks({ api: 'failed', db: 'failed' });
    });
    return () => abort.abort();
  }, [attempt]);

  const failed = checks.api === 'failed' || checks.db === 'failed';
  const slow = checks.api === 'slow' || checks.db === 'slow';
  const retry = () => {
    setChecks(START);
    setAttempt((n) => n + 1);
  };

  return (
    <>
      <header className="head">
        <h1>Giao hàng DNA</h1>
      </header>
      <div className="scroll pad" aria-live="polite">
        {slow && (
          <p className="tip" style={{ marginBottom: 16 }}>
            <Icon name="wait" />
            <span>Đang khởi động máy chủ, khoảng 1 phút.</span>
          </p>
        )}
        {failed && (
          <p className="tip" style={{ marginBottom: 16 }}>
            <Icon name="warn" />
            <span>Chưa kết nối được máy chủ. Kiểm tra mạng rồi bấm Thử lại.</span>
          </p>
        )}
        <ol className="road">
          <StatusRow mark="1" title="Máy chủ" status={checks.api} />
          <StatusRow mark="2" title="Cơ sở dữ liệu" status={checks.db} />
        </ol>
      </div>
      {failed && (
        <div className="dock">
          <Button onClick={retry}>Thử lại</Button>
        </div>
      )}
    </>
  );
}

function StatusRow({ mark, title, status }: { mark: string; title: string; status: Status }) {
  return (
    <li>
      <KmStone tone={STONE[status]}>{mark}</KmStone>
      <span className="g">
        <h3>{title}</h3>
        <span className="s mut">{TEXT[status]}</span>
      </span>
    </li>
  );
}
