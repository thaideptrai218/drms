'use client';

import Link from 'next/link';
import type { FormEvent, ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';

interface FormScreenProps {
  title: string;
  subtitle?: string;
  back: string;
  /** Replaces the link back when the form is part of another screen. */
  onBack?: () => void;
  submitLabel: string;
  /** From `useForm`. */
  form: { onSubmit: (event: FormEvent<HTMLFormElement>) => void; failure: string; signedOut: boolean; saving: boolean };
  /** Shows the values without letting them be changed. */
  readOnly?: boolean;
  children: ReactNode;
}

/** A full screen form with its one main button at the bottom. */
export function FormScreen({ title, subtitle, back, onBack, submitLabel, form, readOnly, children }: FormScreenProps) {
  return (
    <form className="form" onSubmit={form.onSubmit} noValidate>
      <ScreenHeader title={title} subtitle={subtitle} back={back} onBack={onBack} />
      <div className="scroll pad">
        <fieldset className="stack" disabled={readOnly}>
          {children}
        </fieldset>
      </div>
      {!readOnly && (
        <div className="dock">
          {form.failure && (
            <div role="alert">
              <Notice icon="warn">
                {form.failure} {form.signedOut && <Link className="lk" href="/dang-nhap">Mở trang đăng nhập</Link>}
              </Notice>
            </div>
          )}
          <Button type="submit" disabled={form.saving}>
            {form.saving ? 'Đang lưu' : submitLabel}
          </Button>
        </div>
      )}
    </form>
  );
}
