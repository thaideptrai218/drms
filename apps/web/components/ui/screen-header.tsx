import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon } from './icon';

interface ScreenHeaderProps {
  title: string;
  subtitle?: ReactNode;
  /** Parent screen. Tabs have none. */
  back?: string;
  action?: ReactNode;
}

export function ScreenHeader({ title, subtitle, back, action }: ScreenHeaderProps) {
  return (
    <header className="head">
      <div className="row g" style={{ gap: 4 }}>
        {back && (
          <Link className="ib" href={back} aria-label="Quay lại">
            <Icon name="back" />
          </Link>
        )}
        <div className="g">
          <h1 style={back ? { fontSize: 24 } : undefined}>{title}</h1>
          {subtitle && <p className="mut">{subtitle}</p>}
        </div>
      </div>
      {action}
    </header>
  );
}
