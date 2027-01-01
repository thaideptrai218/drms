import type { DeliveryEvent } from '@drms/shared';

export type Position = Pick<DeliveryEvent, 'gps' | 'gpsProblem'>;
export const NO_POSITION: Position = { gps: null, gpsProblem: 'unavailable' };
const PATIENCE_MS = 5_000;

/** Never fails and never takes long: a delivery counts without a position too. */
export const positionNow = () =>
  new Promise<Position>((resolve) => {
    if (!navigator.geolocation) return resolve(NO_POSITION);
    // Its own clock does not run while the browser asks for permission.
    setTimeout(() => resolve(NO_POSITION), PATIENCE_MS);
    navigator.geolocation.getCurrentPosition(
      ({ coords: { latitude: lat, longitude: lng, accuracy: accuracyM } }) => resolve({ gps: { lat, lng, accuracyM }, gpsProblem: null }),
      ({ code }) => resolve({ gps: null, gpsProblem: code === 1 ? 'denied' : 'unavailable' }),
      { enableHighAccuracy: true, timeout: PATIENCE_MS, maximumAge: 20_000 },
    );
  });
