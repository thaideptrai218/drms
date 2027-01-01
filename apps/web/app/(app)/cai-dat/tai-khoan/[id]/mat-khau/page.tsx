'use client';

import { resetPasswordSchema } from '@drms/shared';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { Field } from '@/components/form/field';
import { FormScreen } from '@/components/form/form-screen';
import { ButtonLink } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { apiSend } from '@/lib/api-client';
import { useForm } from '@/lib/use-form';

export default function ResetPasswordPage() {
  const { id } = useParams<{ id: string }>();
  const back = `/cai-dat/tai-khoan/${id}`;
  const [done, setDone] = useState(false);
  const { text, form } = useForm({
    initial: { newPassword: '' },
    schema: resetPasswordSchema,
    toInput: (values) => values,
    submit: async (input) => {
      await apiSend('POST', `/users/${id}/reset-password`, input);
      setDone(true);
    },
  });

  if (done) {
    return (
      <>
        <ScreenHeader title="Đặt lại mật khẩu" back={back} />
        <div className="scroll pad" role="status">
          <Notice icon="ok">Đã đặt lại. Báo mật khẩu mới cho người dùng để đăng nhập lại.</Notice>
        </div>
        <div className="dock">
          <ButtonLink href="/cai-dat/tai-khoan">Xong</ButtonLink>
        </div>
      </>
    );
  }
  return (
    <FormScreen title="Đặt lại mật khẩu" back={back} submitLabel="Đặt lại mật khẩu" form={form}>
      <Field
        {...text('newPassword')}
        label="Mật khẩu mới"
        type="password"
        autoComplete="new-password"
        hint="Ít nhất 8 ký tự. Người này sẽ bị đăng xuất khỏi mọi máy."
      />
    </FormScreen>
  );
}
