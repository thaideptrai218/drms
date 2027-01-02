import { type DriverStop, formatPhone, navigationUrl } from '@drms/shared';
import { StopCard } from '@/components/map/stop-card';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { formatPlace } from '@/lib/format-place';
import { ShopPhoto } from './shop-photo';
import type { Driving } from './use-driver';

const narrow = { flex: 'none', width: 52, padding: 0 } as const;

interface DriverStopCardProps {
  driving: Driving;
  stop: DriverStop;
  onClose: () => void;
  onDetail: () => void;
}

/** A stop that was tapped on the driver's map, with what the driver may want to do about it. */
export function DriverStopCard({ driving, stop, onClose, onDetail }: DriverStopCardProps) {
  const { view, driver } = driving;
  const { current, remaining, numberOf } = view;
  const left = remaining.includes(stop);
  const codes = stop.invoices.map(({ code }) => code).join(', ');
  return (
    <StopCard
      number={numberOf(stop)}
      tone={stop === current ? 'current' : left ? undefined : 'muted'}
      name={stop.name}
      location={stop.location}
      about={[formatPlace(stop.address, stop.region), [codes, stop.phone && formatPhone(stop.phone)].filter(Boolean).join(', '), left ? '' : 'Đã xử lý']}
      photo={
        stop.photo && (
          <span className="ph">
            <ShopPhoto key={stop.photo} userId={driver.id} customerId={stop.customerId} photo={stop.photo} />
          </span>
        )
      }
      onClose={onClose}
    >
      <Button className="g" onClick={onDetail}>
        Xem chi tiết
      </Button>
      <a className="b alt" style={narrow} href={navigationUrl(stop.location)} target="_blank" rel="noreferrer" aria-label="Chỉ đường bằng Google Maps">
        <Icon name="nav" />
      </a>
      {stop.phone && (
        <a className="b alt" style={narrow} href={`tel:${stop.phone}`} aria-label="Gọi khách">
          <Icon name="phone" />
        </a>
      )}
    </StopCard>
  );
}
