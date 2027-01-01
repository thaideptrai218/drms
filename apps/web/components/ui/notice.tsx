import type { ReactNode } from 'react';
import { Icon, type IconName } from './icon';

/** One message about the whole screen. Say what to do next. The `ok` icon makes it a success message. */
export function Notice({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <p className={icon === 'ok' ? 'tip ok' : 'tip'}>
      <Icon name={icon} />
      <span>{children}</span>
    </p>
  );
}
