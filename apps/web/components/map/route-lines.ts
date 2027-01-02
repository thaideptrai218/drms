import type { Coordinates } from '@drms/shared';
import type { GeoJSONSource, Map } from '@vietmap/vietmap-gl-js/dist/vietmap-gl';

const GO = '#0b4ea2';
/** `road` is the one to follow, `later` what comes after it, `driven` what lies behind, `ghost` another order. */
const LINES = ['ghost', 'later', 'driven', 'road'] as const;
type RouteLine = (typeof LINES)[number];

/** From the bottom up. */
const PAINT = [
  { id: 'ghost', line: 'ghost', paint: { 'line-color': '#7b8791', 'line-width': 4, 'line-opacity': 0.5 } },
  { id: 'later-edge', line: 'later', paint: { 'line-color': '#fff', 'line-width': 6 } },
  { id: 'later', line: 'later', paint: { 'line-color': '#8fb0d9', 'line-width': 3.5 } },
  { id: 'driven', line: 'driven', paint: { 'line-color': '#9aa5ad', 'line-width': 5 } },
  { id: 'road-edge', line: 'road', paint: { 'line-color': '#fff', 'line-width': 13 } },
  { id: 'road', line: 'road', paint: { 'line-color': GO, 'line-width': 9.5 } },
] satisfies { id: string; line: RouteLine; paint: object }[];

const shape = (path: readonly Coordinates[]) => ({
  type: 'Feature' as const,
  properties: {},
  geometry: { type: 'LineString' as const, coordinates: path.map(({ lat, lng }) => [lng, lat]) },
});

/** A white chevron that points along the road. Twice as large as shown, for sharp screens. */
function arrow() {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [36, 36];
  const pen = canvas.getContext('2d')!;
  Object.assign(pen, { strokeStyle: '#fff', lineWidth: 5, lineCap: 'round', lineJoin: 'round' });
  pen.stroke(new Path2D('M13 9l9 9-9 9'));
  return pen.getImageData(0, 0, 36, 36);
}

/** Once for each map, before the first `drawLine`. */
export function addRouteLines(map: Map) {
  for (const line of LINES) map.addSource(line, { type: 'geojson', data: shape([]) });
  for (const { id, line, paint } of PAINT) map.addLayer({ id, type: 'line', source: line, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint });
  map.addImage('road-arrow', arrow(), { pixelRatio: 2 });
  map.addLayer({
    id: 'road-arrows',
    type: 'symbol',
    source: 'road',
    layout: { 'symbol-placement': 'line', 'symbol-spacing': 44, 'icon-image': 'road-arrow', 'icon-allow-overlap': true, 'icon-ignore-placement': true },
  });
}

/** An empty path takes the line away. */
export const drawLine = (map: Map, line: RouteLine, path: readonly Coordinates[]) => (map.getSource(line) as GeoJSONSource).setData(shape(path));
