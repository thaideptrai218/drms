/** Which way a phone points, from its angles. Flat on a seat its top counts; upright in a holder, its back. */
export function headingOf(alpha: number, beta: number, gamma: number) {
  if (Math.abs(beta) < 50) return (360 - alpha) % 360;
  const [a, b, c] = [alpha, beta, gamma].map((degrees) => (degrees * Math.PI) / 180) as [number, number, number];
  const east = -Math.cos(a) * Math.sin(c) - Math.sin(a) * Math.sin(b) * Math.cos(c);
  const north = -Math.sin(a) * Math.sin(c) + Math.cos(a) * Math.sin(b) * Math.cos(c);
  return ((Math.atan2(east, north) * 180) / Math.PI + 360) % 360;
}

interface Turned extends DeviceOrientationEvent {
  /** iPhones know north only here. */
  webkitCompassHeading?: number;
}

/** Tells in degrees from north where the phone points, until the returned function is called. Silent on devices without a compass. */
export function watchHeading(tell: (degrees: number) => void) {
  const read = (event: Event) => {
    const { webkitCompassHeading, absolute, alpha, beta, gamma } = event as Turned;
    const heading = webkitCompassHeading ?? (absolute && alpha !== null ? headingOf(alpha, beta ?? 0, gamma ?? 0) : undefined);
    if (heading !== undefined) tell((heading + (window.screen.orientation?.angle ?? 0)) % 360);
  };
  const name = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
  window.addEventListener(name, read);
  return () => window.removeEventListener(name, read);
}

/** iPhones ask the person first, and only right after a tap. */
export function allowCompass() {
  const asking = globalThis.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined;
  void asking?.requestPermission?.().catch(() => undefined);
}
