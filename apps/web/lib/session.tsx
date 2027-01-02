'use client';

import { roleSchema } from '@drms/shared';
import { useRouter } from 'next/navigation';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { ApiCallError, apiGet, errorMessage } from './api-client';
import { rememberDriver } from './offline/device';
import { waitForServer } from './wait-for-server';

const meSchema = z.object({ id: z.uuid(), username: z.string(), name: z.string(), role: roleSchema });
export type Me = z.infer<typeof meSchema>;

interface Session {
  me: Me;
  /** Call when the API says the session has ended. */
  leave: () => void;
}

const SessionContext = createContext<Session | null>(null);

export function useSession() {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession needs a SessionProvider above it.');
  return session;
}

/** Asks who is signed in; when the API is asleep, waits for it and asks again. */
export async function loadMe(signal: AbortSignal, onSlow: () => void): Promise<Me> {
  const slow = setTimeout(onSlow, 3_000);
  try {
    return await apiGet('/auth/me', meSchema, signal);
  } catch (error) {
    const unreachable = error instanceof ApiCallError && error.code === 'OFFLINE';
    if (!unreachable || !(await waitForServer('/api/health', { signal, onSlow: () => undefined }))) throw error;
    return await apiGet('/auth/me', meSchema, signal);
  } finally {
    clearTimeout(slow);
  }
}

type State = { me?: Me; slow?: boolean; error?: string };

/** Shows its children only to a signed-in person; everyone else is sent to the sign-in screen. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<State>({});
  const [attempt, setAttempt] = useState(0);
  const leave = useCallback(() => router.replace('/dang-nhap'), [router]);

  useEffect(() => {
    const abort = new AbortController();
    const show = (next: State) => {
      if (!abort.signal.aborted) setState(next);
    };
    loadMe(abort.signal, () => show({ slow: true })).then(
      (me) => {
        // The driving screen trusts this name while there is no network, so it must follow who signs in.
        void rememberDriver(me).catch(() => undefined);
        show({ me });
      },
      (error: unknown) => {
        if (abort.signal.aborted) return;
        if (error instanceof ApiCallError && error.code === 'AUTH_REQUIRED') leave();
        else show({ error: errorMessage(error) });
      },
    );
    return () => abort.abort();
  }, [attempt, leave]);

  if (state.me) return <SessionContext value={{ me: state.me, leave }}>{children}</SessionContext>;
  return (
    <>
      <div className="scroll pad" style={{ paddingTop: 24 }} aria-live="polite">
        {state.slow && <Notice icon="wait">Đang khởi động máy chủ, khoảng 1 phút.</Notice>}
        {state.error && <Notice icon="warn">{state.error}</Notice>}
      </div>
      {state.error && (
        <div className="dock">
          <Button
            onClick={() => {
              setState({});
              setAttempt((n) => n + 1);
            }}
          >
            Thử lại
          </Button>
        </div>
      )}
    </>
  );
}
