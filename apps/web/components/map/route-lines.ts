import type { Coordinates } from '@drms/shared';
import type { GeoJSONSource, Map } from '@vietmap/vietmap-gl-js/dist/vietmap-gl';

const GO = '#0b4ea2';
/** From the bottom up. */
const LINES = ['ghost', 'road', 'dash'] as const;
type RouteLine = (typeof LINES)[number];

const PAINT = [
  { id: 'ghost', line: 'ghost', paint: { 'line-color': '#7b8791', 'line-width': 4, 'line-opacity': 0.5 } },
  { id: 'road-edge', line: 'road', paint: { 'line-color': '#fff', 'line-width': 9 } },
  { id: 'road', line: 'road', paint: { 'line-color': GO, 'line-width': 5 } },
  { id: 'dash', line: 'dash', paint: { 'line-color': GO, 'line-width': 4, 'line-dasharray': [1.5, 2] } },
] satisfies { id: string; line: RouteLine; paint: object }[];

const shape = (path: readonly Coordinates[]) => ({
  type: 'Feature' as const,
  properties: {},
  geometry: { type: 'LineString' as const, coordinates: path.map(({ lat, lng }) => [lng, lat]) },
});

/** Once for each map, before the first `drawLine`. */
export function addRouteLines(map: Map) {
  for (const line of LINES) map.addSource(line, { type: 'geojson', data: shape([]) });
  for (const { id, line, paint } of PAINT) map.addLayer({ id, type: 'line', source: line, layout: { 'line-cap': line === 'dash' ? 'butt' : 'round', 'line-join': 'round' }, paint });
}

/** An empty path takes the line away. */
export const drawLine = (map: Map, line: RouteLine, path: readonly Coordinates[]) => (map.getSource(line) as GeoJSONSource).setData(shape(path));
