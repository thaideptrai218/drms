'use client';

import { changePasswordSchema } from '@drms/shared';
import { useState } from 'react';
import { Field } from '@/components/form/field';
import { FormScreen } from '@/components/form/form-screen';
import { ButtonLink } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { apiSend } from '@/lib/api-client';
import { useSession } from '@/lib/session';
import { useForm } from '@/lib/use-form';

export default function ChangePasswordPage() {
  const { me } = useSession();
  const [done, setDone] = useState(false);
  const { text, form } = useForm({
    initial: { currentPassword: '', newPassword: '' },
    schema: changePasswordSchema,
    toInput: (values) => values,
    submit: async (input) => {
      await apiSend('POST', '/auth/change-password', input);
      setDone(true);
    },
  });

  if (done) {
    return (
      <>
        <ScreenHeader title="Đổi mật khẩu" back="/cai-dat" />
        <div className="scroll pad" role="status">
          <Notice icon="ok">Đã đổi mật khẩu. Các máy khác đã bị đăng xuất, máy này vẫn dùng tiếp.</Notice>
        </div>
        <div className="dock">
          <ButtonLink href="/cai-dat">Xong</ButtonLink>
        </div>
      </>
    );
  }
  return (
    <FormScreen title="Đổi mật khẩu" back="/cai-dat" submitLabel="Đổi mật khẩu" form={form}>
      {/* Lets the phone's password manager know whose password this is. */}
      <input type="text" name="username" autoComplete="username" value={me.username} readOnly hidden />
      <Field {...text('currentPassword')} label="Mật khẩu đang dùng" type="password" autoComplete="current-password" />
      <Field {...text('newPassword')} label="Mật khẩu mới" type="password" autoComplete="new-password" hint="Ít nhất 8 ký tự." />
    </FormScreen>
  );
}
