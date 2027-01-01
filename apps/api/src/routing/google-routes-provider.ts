import type { Coordinates } from '@drms/shared';
import { z } from 'zod';
import { ApiError } from '../http/api-error.ts';
import { NoRouteError, type RoutingProvider } from './routing-provider.ts';

const ENDPOINT = 'https://routes.googleapis.com/directions/v2:computeRoutes';
/** Asking for more fields than needed can move a request to a dearer price. */
const LEG_FIELDS = ['routes.legs.distanceMeters', 'routes.legs.duration', 'routes.legs.polyline.encodedPolyline'];
const ORDER_FIELD = 'routes.optimizedIntermediateWaypointIndex';
const TIMEOUT_MS = 12_000;

const DOWN = 'Google chưa trả lời. Thử lại sau ít phút, hoặc tự xếp thứ tự rồi đi.';
const REFUSED = 'Google từ chối yêu cầu xếp đường. Báo quản trị kiểm tra khóa Google. Trong lúc chờ, tự xếp thứ tự rồi đi.';

/** Google leaves out every number that is zero. */
const answerSchema = z.object({
  routes: z
    .array(
      z.object({
        optimizedIntermediateWaypointIndex: z.array(z.int()).default([]),
        legs: z.array(
          z.object({
            distanceMeters: z.number().default(0),
            duration: z
              .string()
              .regex(/^\d+(\.\d+)?s$/)
              .default('0s'),
            polyline: z.object({ encodedPolyline: z.string().default('') }).default({ encodedPolyline: '' }),
          }),
        ),
      }),
    )
    .default([]),
});

const waypoint = ({ lat, lng }: Coordinates) => ({ location: { latLng: { latitude: lat, longitude: lng } } });
const isPermutation = (order: number[], length: number) => order.length === length && new Set(order).size === length && order.every((i) => i >= 0 && i < length);

interface GoogleOptions {
  key: string;
  /** Takes one request from this month's allowance, or refuses. Called before every request. */
  spend: () => Promise<void>;
  onProblem?: (detail: { status?: number; reason?: string }) => void;
  fetch?: typeof fetch;
}

/** Google Routes, without live traffic: that is another price and no use for a whole day's trip. */
export function createGoogleRoutes({ key, spend, onProblem, fetch: send = fetch }: GoogleOptions): RoutingProvider {
  const post = (body: unknown, fields: string[]) =>
    send(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key, 'x-goog-fieldmask': fields.join(',') },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

  /** Busy or silent is worth one more try, which counts as another request. */
  async function request(body: unknown, fields: string[]) {
    for (let attempt = 1; ; attempt += 1) {
      await spend();
      const response = await post(body, fields).catch(() => undefined);
      if (response?.ok) return response.json().catch(() => undefined) as Promise<unknown>;
      const reason = response && (await response.json().then((json) => String(json?.error?.status ?? ''), () => ''));
      onProblem?.({ status: response?.status, reason });
      const passing = !response || response.status === 429 || response.status >= 500;
      if (!passing) throw new ApiError('PROVIDER_UNAVAILABLE', REFUSED);
      if (attempt === 2) throw new ApiError('PROVIDER_UNAVAILABLE', DOWN);
    }
  }

  async function drive(start: Coordinates, points: Coordinates[], end: Coordinates, optimize: boolean) {
    const body = {
      origin: waypoint(start),
      destination: waypoint(end),
      intermediates: points.map(waypoint),
      travelMode: 'DRIVE',
      routingPreference: 'TRAFFIC_UNAWARE',
      polylineQuality: 'OVERVIEW',
      ...(optimize && { optimizeWaypointOrder: true }),
    };
    const answer = answerSchema.safeParse(await request(body, optimize ? [ORDER_FIELD, ...LEG_FIELDS] : LEG_FIELDS));
    const route = answer.data?.routes[0];
    if (answer.success && !route) throw new NoRouteError();
    if (!route || route.legs.length !== points.length + 1) throw new ApiError('PROVIDER_UNAVAILABLE', DOWN);
    const legs = route.legs.map(({ distanceMeters, duration, polyline }) => ({
      km: distanceMeters / 1_000,
      minutes: Number.parseFloat(duration) / 60,
      line: polyline.encodedPolyline,
    }));
    return { sequence: route.optimizedIntermediateWaypointIndex, legs };
  }

  return {
    async order(start, points, end) {
      // Nothing to choose, and Google answers an order of a single point in its own way.
      const choice = points.length > 1;
      const { sequence, legs } = await drive(start, points, end, choice);
      if (!choice) return { sequence: points.map((_, i) => i), legs };
      if (!isPermutation(sequence, points.length)) throw new ApiError('PROVIDER_UNAVAILABLE', DOWN);
      return { sequence, legs };
    },
    async measure(path) {
      return (await drive(path[0]!, path.slice(1, -1), path.at(-1)!, false)).legs;
    },
  };
}
