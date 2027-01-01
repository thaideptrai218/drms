'use client';

import { signInSchema } from '@drms/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Field } from '@/components/form/field';
import { Button } from '@/components/ui/button';
import { KmStone } from '@/components/ui/km-stone';
import { Notice } from '@/components/ui/notice';
import { apiSend } from '@/lib/api-client';
import { useForm } from '@/lib/use-form';
import { waitForServer } from '@/lib/wait-for-server';

export default function SignInPage() {
  const router = useRouter();
  const [slow, setSlow] = useState(false);
  const { text, form } = useForm({
    initial: { username: '', password: '' },
    schema: signInSchema,
    toInput: (values) => values,
    submit: async (input) => {
      await apiSend('POST', '/auth/sign-in', input);
      // Back to the trip that was interrupted, as a page that opens without a network too.
      if (new URLSearchParams(window.location.search).has('tai-xe')) return window.location.replace('/tai-xe');
      router.replace('/chuyen');
    },
  });

  // Starts a sleeping server while the person is still typing.
  useEffect(() => {
    const abort = new AbortController();
    void waitForServer('/api/health', { signal: abort.signal, onSlow: () => setSlow(true) }).then(() => {
      if (!abort.signal.aborted) setSlow(false);
    });
    return () => abort.abort();
  }, []);

  return (
    <form className="form" onSubmit={form.onSubmit} noValidate>
      <div className="scroll pad">
        <div className="stack" style={{ paddingTop: 40 }}>
          <div className="row" style={{ gap: 18, alignItems: 'flex-end', marginBottom: 12 }}>
            <KmStone big>
              <i>km</i>0
            </KmStone>
            <div>
              <h1>Giao hàng DNA</h1>
              <p className="mut">Đăng nhập để bắt đầu</p>
            </div>
          </div>
          <Field {...text('username')} label="Tên đăng nhập" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          <Field {...text('password')} label="Mật khẩu" type="password" autoComplete="current-password" />
          <p className="s mut">Quên mật khẩu thì nhờ quản trị đặt lại.</p>
        </div>
      </div>
      <div className="dock">
        <div aria-live="polite">
          {slow && <Notice icon="wait">Đang khởi động máy chủ, khoảng 1 phút.</Notice>}
          {form.failure && <Notice icon="warn">{form.failure}</Notice>}
        </div>
        <Button type="submit" disabled={form.saving}>
          {form.saving ? 'Đang đăng nhập' : 'Đăng nhập'}
        </Button>
      </div>
    </form>
  );
}
