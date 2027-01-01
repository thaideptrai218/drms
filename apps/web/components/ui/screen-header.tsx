import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon } from './icon';

interface ScreenHeaderProps {
  title: string;
  subtitle?: ReactNode;
  /** A short line above the title. */
  over?: ReactNode;
  /** Parent screen. Tabs have none. */
  back?: string;
  /** Goes back without leaving the page. */
  onBack?: () => void;
  action?: ReactNode;
}

export function ScreenHeader({ title, subtitle, over, back, onBack, action }: ScreenHeaderProps) {
  return (
    <header className="head">
      <div className="row g" style={{ gap: 4 }}>
        {onBack ? (
          <button type="button" className="ib" onClick={onBack} aria-label="Quay lại">
            <Icon name="back" />
          </button>
        ) : back && (
          <Link className="ib" href={back} aria-label="Quay lại">
            <Icon name="back" />
          </Link>
        )}
        <div className="g">
          {over && <p className="mut">{over}</p>}
          <h1 style={back || onBack ? { fontSize: 24 } : undefined}>{title}</h1>
          {subtitle && <p className="mut">{subtitle}</p>}
        </div>
      </div>
      {action}
    </header>
  );
}
