/// <reference types="google.maps" />
/** Shown to every visitor, so it must be limited in Google Cloud to this site and to the Maps JavaScript API. */
const KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY;
const WAIT_MS = 15_000;

/** Without a key the app draws its own sketch and nothing is missing but the roads behind it. */
export const hasGoogleMaps = Boolean(KEY);

declare global {
  interface Window {
    onGoogleMapsReady?: () => void;
    /** Google calls this when it refuses the key. */
    gm_authFailure?: () => void;
  }
}

let loading: Promise<void> | undefined;
let refused = false;
const onRefused = new Set<() => void>();

/** Tells when Google refuses the key, which it only says after the map is drawn. */
export function watchRefusal(listener: () => void) {
  if (refused) listener();
  onRefused.add(listener);
  return () => void onRefused.delete(listener);
}

/** Loads Google's script once per page. A failure is forgotten, so the next map tries again. */
export function loadGoogleMaps(): Promise<void> {
  if (!KEY || refused) return Promise.reject(new Error('Google Maps is not available'));
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => {
      clearTimeout(timer);
      script.remove();
      loading = undefined;
      reject(new Error('Google Maps did not load'));
    };
    const timer = setTimeout(fail, WAIT_MS);
    window.onGoogleMapsReady = () => {
      clearTimeout(timer);
      resolve();
    };
    window.gm_authFailure = () => {
      refused = true;
      for (const listener of onRefused) listener();
    };
    const query = new URLSearchParams({ key: KEY, v: 'quarterly', loading: 'async', callback: 'onGoogleMapsReady', language: 'vi', region: 'VN' });
    script.src = `https://maps.googleapis.com/maps/api/js?${query}`;
    script.async = true;
    script.onerror = fail;
    document.head.append(script);
  });
  return loading;
}

const OPTIONS: google.maps.MapOptions = {
  disableDefaultUI: true,
  clickableIcons: false,
  // One finger moves the map: these maps never sit inside something that scrolls.
  gestureHandling: 'greedy',
  keyboardShortcuts: false,
};

let shared: { box: HTMLDivElement; map: google.maps.Map } | undefined;

/**
 * Google counts every map that is created, so the whole visit shares one. It moves into whichever
 * screen shows a map; `release` takes it out again. Only one screen can hold it at a time.
 */
export async function borrowMap(into: HTMLElement, options: google.maps.MapOptions = {}) {
  await loadGoogleMaps();
  if (!shared) {
    const box = document.createElement('div');
    box.style.cssText = 'position:absolute;inset:0';
    into.append(box);
    shared = { box, map: new google.maps.Map(box, { ...OPTIONS, mapTypeId: 'roadmap', ...options }) };
  } else {
    into.append(shared.box);
    shared.map.setOptions({ ...OPTIONS, mapTypeId: 'roadmap', ...options });
  }
  const { box, map } = shared;
  return {
    map,
    release: () => {
      if (box.parentElement === into) box.remove();
    },
  };
}
