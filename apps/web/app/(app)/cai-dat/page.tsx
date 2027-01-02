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
import { readDevice, signOutDriver } from '@/lib/offline/device';
import { dropScreen } from '@/lib/offline/readiness';
import { catalogKey } from '@/lib/scan-catalog';
import { useSession } from '@/lib/session';

const RECORDS: { href: string; label: string; icon: IconName }[] = [
  { href: '/cai-dat/tai-khoan', label: 'Tài khoản', icon: 'man' },
  { href: '/cai-dat/kho', label: 'Kho', icon: 'home' },
  { href: '/cai-dat/xe', label: 'Xe', icon: 'truck' },
  { href: '/cai-dat/khu-vuc', label: 'Khu vực', icon: 'pin' },
  { href: '/cai-dat/lich-giao', label: 'Lịch giao', icon: 'cal' },
  { href: '/cai-dat/luot-google', label: 'Lượt tính đường Google', icon: 'road' },
];

export default function SettingsPage() {
  const router = useRouter();
  const { me } = useSession();
  const [error, setError] = useState('');
  /** Results nobody but this phone has. */
  const [unsent, setUnsent] = useState(0);

  async function signOut() {
    setError('');
    try {
      const { events } = await readDevice(me.id).catch(() => ({ events: [] }));
      const waiting = events.filter(({ state }) => state === 'waiting').length;
      if (waiting && !unsent) return setUnsent(waiting);
      await apiSend('POST', '/auth/sign-out');
      // Names and addresses must not stay on a shared phone. Work not sent yet does.
      await removeLocal(catalogKey(me.id));
      await signOutDriver(me.id).catch(() => undefined);
      await dropScreen();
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
          <div className="set">
            <Link href="/bao-cao">
              <Icon name="list" />
              <h3 className="g">Báo cáo giao hàng</h3>
              <Icon name="next" />
            </Link>
          </div>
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
          {unsent > 0 && (
            <Notice icon="warn">
              Còn {unsent} kết quả giao hàng chưa gửi, chỉ có trên máy này. Mở chuyến đang đi để gửi trước.{' '}
              <a className="lk" href="/tai-xe">
                Mở chuyến
              </a>{' '}
              <button type="button" className="lk" onClick={signOut}>
                Vẫn đăng xuất, đăng nhập lại trên máy này để gửi sau
              </button>
            </Notice>
          )}
          <div aria-live="polite">{error && <Notice icon="warn">{error}</Notice>}</div>
        </div>
      </div>
    </>
  );
}
