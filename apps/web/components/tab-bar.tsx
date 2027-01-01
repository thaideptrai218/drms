'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, type IconName } from './ui/icon';

const TABS: { href: string; label: string; icon: IconName }[] = [
  { href: '/chuyen', label: 'Chuyến', icon: 'road' },
  { href: '/hoa-don', label: 'Hóa đơn', icon: 'file' },
  { href: '/khach', label: 'Khách', icon: 'shop' },
];

/** Bottom navigation, only on the three top screens. */
export function TabBar() {
  const path = usePathname();
  return (
    <nav className="nav" aria-label="Chính">
      {TABS.map(({ href, label, icon }) => (
        <Link key={href} href={href} {...(path === href && { className: 'on', 'aria-current': 'page' as const })}>
          <Icon name={icon} />
          {label}
        </Link>
      ))}
    </nav>
  );
}
