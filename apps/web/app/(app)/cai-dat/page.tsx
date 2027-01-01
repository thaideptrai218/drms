'use client';

import { ROLE_LABEL } from '@drms/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Icon, type IconName } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { apiSend, errorMessage } from '@/lib/api-client';
import { removeLocal } from '@/lib/local-store';
import { catalogKey } from '@/lib/scan-catalog';
import { useSession } from '@/lib/session';

const RECORDS: { href: string; label: string; icon: IconName }[] = [
  { href: '/cai-dat/tai-khoan', label: 'Tài khoản', icon: 'man' },
  { href: '/cai-dat/kho', label: 'Kho', icon: 'home' },
  { href: '/cai-dat/xe', label: 'Xe', icon: 'truck' },
  { href: '/cai-dat/khu-vuc', label: 'Khu vực', icon: 'pin' },
];

export default function SettingsPage() {
  const router = useRouter();
  const { me } = useSession();
  const [error, setError] = useState('');

  async function signOut() {
    setError('');
    try {
      await apiSend('POST', '/auth/sign-out');
      // Names and addresses must not stay on a shared phone. Work not sent yet does.
      await removeLocal(catalogKey(me.id));
      router.replace('/dang-nhap');
    } catch (failure) {
      setError(errorMessage(failure));
    }
  }

  return (
    <>
      <ScreenHeader title="Cài đặt" subtitle={`${me.name}, ${ROLE_LABEL[me.role]}`} back="/chuyen" />
      <div className="scroll pad">
        <div className="stack">
          {me.role !== 'driver' && (
            <div className="set">
              {RECORDS.map(({ href, label, icon }) => (
                <Link key={href} href={href}>
                  <Icon name={icon} />
                  <h3 className="g">{label}</h3>
                  <Icon name="next" />
                </Link>
              ))}
            </div>
          )}
          <div className="set">
            <Link href="/cai-dat/mat-khau">
              <Icon name="lock" />
              <h3 className="g">Đổi mật khẩu</h3>
              <Icon name="next" />
            </Link>
            <button type="button" onClick={signOut}>
              <Icon name="exit" />
              <h3 className="g">Đăng xuất</h3>
            </button>
          </div>
          <div aria-live="polite">{error && <Notice icon="warn">{error}</Notice>}</div>
        </div>
      </div>
    </>
  );
}
