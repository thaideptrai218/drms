import type { Coordinates } from '@drms/shared';
import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { KmStone } from '@/components/ui/km-stone';
import { CoordinatesLine } from './coordinates-line';

interface StopCardProps {
  number: number;
  tone?: 'current' | 'done' | 'muted';
  name: string;
  /** One line each; empty ones are left out. */
  about: string[];
  location: Coordinates;
  photo?: ReactNode;
  onClose: () => void;
  /** What can be done about this stop. */
  children: ReactNode;
}

/** Who is behind the stone that was tapped on the map. */
export function StopCard({ number, tone, name, about, location, photo, onClose, children }: StopCardProps) {
  return (
    <div className="stopcard" role="group" aria-label={name}>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        {photo ?? <KmStone tone={tone}>{number}</KmStone>}
        <div className="g" aria-live="polite">
          <h3>
            {photo && `${number}. `}
            {name}
          </h3>
          {about.filter(Boolean).map((line) => (
            <span key={line} className="s mut num ln">
              {line}
            </span>
          ))}
          <CoordinatesLine location={location} />
        </div>
        <button type="button" className="ib" style={{ margin: '-6px -6px 0 0' }} aria-label="Đóng" onClick={onClose}>
          <Icon name="x" />
        </button>
      </div>
      <div className="row" style={{ gap: 8 }}>
        {children}
      </div>
    </div>
  );
}
