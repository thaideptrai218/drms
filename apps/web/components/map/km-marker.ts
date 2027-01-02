const svg = (width: number, height: number, box: string, body: string) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${box}">${body}</svg>`)}`;

/** CSS variables do not reach into an image, so the two colours are repeated here. */
const GO = '#0b4ea2';
const INK = '#15202b';
const COLOR = { next: GO, held: INK, current: '#c8102e', finished: '#7b8791' };
export type StoneTone = keyof typeof COLOR;

/** The kilometre stone of the lists, as a picture for Google's map. Stops without a number get a dot. */
export function stoneIcon(number: number | undefined, tone: StoneTone): google.maps.Icon {
  const scale = tone === 'held' || tone === 'current' ? 1.9 : 1.35;
  const color = COLOR[tone];
  const [width, height] = [24 * scale, 26 * scale];
  const mark = number
    ? `<path d="M-10-3a10 10 0 0120 0z" fill="${color}"/><text y="8.5" text-anchor="middle" font-family="Arial Narrow,Arial,sans-serif" font-weight="700" font-size="11" fill="${INK}">${number}</text>`
    : `<circle r="3.5" fill="${color}"/>`;
  return {
    url: svg(width, height, '-12 -14 24 26', `<path d="M-10 11V-3a10 10 0 0120 0V11z" fill="#fff" stroke="${color}" stroke-width="2"/>${mark}`),
    // The foot of the stone stands on the place.
    anchor: new google.maps.Point(width / 2, height),
  };
}

export const depotIcon = (): google.maps.Icon => ({
  url: svg(44, 26, '0 0 44 26', `<rect x="1" y="1" width="42" height="24" rx="4" fill="${INK}" stroke="#fff" stroke-width="2"/><text x="22" y="18" text-anchor="middle" font-family="Arial,sans-serif" font-weight="600" font-size="13" fill="#fff">Kho</text>`),
  anchor: new google.maps.Point(22, 13),
});
