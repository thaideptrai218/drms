import type * as Vietmap from '@vietmap/vietmap-gl-js/dist/vietmap-gl';

/** Shown to every visitor, so it must be limited to this site in VIETMAP's console. Not the services key. */
const KEY = process.env.NEXT_PUBLIC_VIETMAP_TILE_KEY;
const WAIT_MS = 15_000;
const STYLES = { roads: 'tm', satellite: 'hm' } as const;
export type MapLook = keyof typeof STYLES;

/** Without a key the app draws its own sketch and nothing is missing but the roads behind it. */
export const hasMap = Boolean(KEY);

export interface OpenMap {
  gl: typeof Vietmap;
  map: Vietmap.Map;
}

/** Fetched here and not by the library, which would not say that the key was refused. */
export async function readStyle(look: MapLook): Promise<Vietmap.MapOptions['style']> {
  const response = await fetch(`https://maps.vietmap.vn/maps/styles/${STYLES[look]}/style.json?apikey=${KEY}`, { signal: AbortSignal.timeout(WAIT_MS) });
  if (!response.ok) throw new Error(`The map style was refused: ${response.status}`);
  return response.json();
}

/** Opens a map that fills `into`. Fails without a key, network or WebGL. Whoever opens it calls `map.remove()`. */
export async function openMap(into: HTMLElement, options: Partial<Vietmap.MapOptions> = {}): Promise<OpenMap> {
  if (!KEY) throw new Error('There is no map key');
  const [library, style] = await Promise.all([import('@vietmap/vietmap-gl-js/dist/vietmap-gl'), readStyle('roads')]);
  // The library is one old style file: everything hangs on its default export.
  const gl = (library as unknown as { default?: typeof Vietmap }).default ?? library;
  // A box of its own, because removing a map also takes its class from the element it was in.
  const container = document.createElement('div');
  container.style.cssText = 'position:absolute;inset:0';
  into.append(container);
  const map = new gl.Map({ container, style, dragRotate: false, touchPitch: false, pitchWithRotate: false, ...options });
  map.touchZoomRotate.disableRotation();
  map.once('remove', () => container.remove());
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      map.remove();
      reject(new Error('The map did not open'));
    }, WAIT_MS);
    map.once('style.load', () => {
      clearTimeout(timer);
      resolve();
    });
  });
  return { gl, map };
}
