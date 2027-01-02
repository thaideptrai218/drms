/** CSS variables do not reach into an image, so the colours are repeated here. */
const GO = '#0b4ea2';
const INK = '#15202b';
const HERE = '#c8102e';
const COLOR = { next: GO, held: INK, current: HERE, finished: '#7b8791' };
export type StoneTone = keyof typeof COLOR;

/** A picture for the map. Taps go through it: the map looks for the nearest stop itself. */
function picture(width: number, height: number, box: string, body: string) {
  const image = new Image(width, height);
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${box}">${body}</svg>`)}`;
  image.alt = '';
  image.style.pointerEvents = 'none';
  return image;
}

/** The kilometre stone of the lists. Its foot stands on the place. Stops without a number get a dot, and finished ones are nothing more. */
export function stoneImage(number: number | undefined, tone: StoneTone) {
  const color = COLOR[tone];
  if (tone === 'finished') return picture(14, 14, '-7 -7 14 14', `<circle r="5" fill="${color}" stroke="#fff" stroke-width="2"/>`);
  const scale = tone === 'held' || tone === 'current' ? 1.35 : 1;
  const mark = number
    ? `<path d="M-10-3a10 10 0 0120 0z" fill="${color}"/><text y="8.5" text-anchor="middle" font-family="Arial Narrow,Arial,sans-serif" font-weight="700" font-size="11" fill="${INK}">${number}</text>`
    : `<circle r="3.5" fill="${color}"/>`;
  return picture(24 * scale, 26 * scale, '-12 -14 24 26', `<path d="M-10 11V-3a10 10 0 0120 0V11z" fill="#fff" stroke="${color}" stroke-width="2"/>${mark}`);
}

export const depotImage = () =>
  picture(36, 21, '0 0 44 26', `<rect x="1" y="1" width="42" height="24" rx="4" fill="${INK}" stroke="#fff" stroke-width="2"/><text x="22" y="18" text-anchor="middle" font-family="Arial,sans-serif" font-weight="600" font-size="13" fill="#fff">Kho</text>`);

/** The driver: a blue dot, or an arrow the way they go once that is known. */
export function hereMarker() {
  const element = document.createElement('div');
  element.className = 'heredot';
  const dot = picture(40, 40, '-20 -20 40 40', `<circle r="18" fill="${GO}" opacity=".18"/><circle r="8.5" fill="${GO}" stroke="#fff" stroke-width="3"/>`);
  const arrow = picture(40, 40, '-20 -20 40 40', `<circle r="18" fill="#fff" stroke="${GO}" stroke-width="1.5"/><path d="M0 -12L9 10L0 5L-9 10Z" fill="${GO}"/>`);
  arrow.hidden = true;
  element.append(dot, arrow);
  return {
    element,
    turn(degrees: number | null) {
      dot.hidden = degrees !== null;
      arrow.hidden = degrees === null;
      arrow.style.transform = `rotate(${degrees ?? 0}deg)`;
    },
  };
}

/** Where the driver starts from when that is not the warehouse. */
export const startImage = () => picture(22, 22, '0 0 22 22', `<circle cx="11" cy="11" r="8.5" fill="${HERE}" stroke="#fff" stroke-width="3"/>`);
