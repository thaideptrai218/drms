import { type Coordinates, decodeLine, encodeLine, type RouteLeg } from '@drms/shared';
import { z } from 'zod';
import { ApiError } from '../http/api-error.ts';
import { NoRouteError, type RoutingProvider } from './routing-provider.ts';

const ENDPOINT = 'https://maps.vietmap.vn/api';
const TIMEOUT_MS = 12_000;
/** A loaded light lorry. The route service asks for a weight, the one that puts stops in order does not. */
const GROSS_WEIGHT_KG = 5_000;

const DOWN = 'Dịch vụ tính đường chưa trả lời. Thử lại sau ít phút, hoặc tự xếp thứ tự rồi đi.';
const REFUSED = 'Dịch vụ tính đường từ chối yêu cầu. Báo quản trị kiểm tra key VIETMAP. Trong lúc chờ, tự xếp thứ tự rồi đi.';
const USED_UP = 'VIETMAP báo hết lượt hôm nay hoặc key chưa được bật. Tự xếp thứ tự rồi vẫn đi được.';

const VIA = 5;
const ARRIVED = 4;

const answerSchema = z.object({
  code: z.string(),
  messages: z.unknown().optional(),
  paths: z
    .array(
      z.object({
        points: z.string(),
        /** Not in the documentation. Starts at the first point, and comes back to it on a round trip. */
        points_order: z.array(z.int()).default([]),
        instructions: z.array(z.object({ sign: z.int(), distance: z.number(), time: z.number(), interval: z.tuple([z.int(), z.int()]) })),
      }),
    )
    .default([]),
});
type Path = z.infer<typeof answerSchema>['paths'][number];

/** A place far from any road, or with no way to it, comes back as an unknown error with these words. */
const NO_ROAD = /cannot find point|no valid trip|unreachable|không có đường nối/i;
const NO_ROAD_CODES = ['ZERO_RESULTS', 'POINT_IN_RESTRICTED_ZONE'];

/**
 * Said for a lorry on a way through several stops even when it can drive between every two of them,
 * so it only counts for a single drive.
 */
const NOT_JOINED = /connection between locations not found/i;
class NotJoinedError extends NoRouteError {}

/** Cuts the drive at every arrival, because the service only gives totals. */
function legsOf({ points, instructions }: Path): RouteLeg[] {
  const places = decodeLine(points);
  const legs: RouteLeg[] = [];
  let from = 0;
  let metres = 0;
  let ms = 0;
  for (const { sign, distance, time, interval } of instructions) {
    metres += distance;
    ms += time;
    if (sign !== VIA && sign !== ARRIVED) continue;
    const to = interval[1];
    legs.push({ km: metres / 1_000, minutes: ms / 60_000, line: encodeLine(places.slice(from, to + 1)) });
    [from, metres, ms] = [to, 0, 0];
  }
  return legs;
}

const samePlace = (a: Coordinates, b: Coordinates) => a.lat === b.lat && a.lng === b.lng;

interface VietmapOptions {
  key: string;
  /** Takes this many transactions from the month's allowance, or refuses. Called before every request. */
  spend: (transactions: number) => Promise<void>;
  onProblem?: (detail: { status?: number; reason?: string }) => void;
  fetch?: typeof fetch;
}

/** VIETMAP's TSP v4 puts stops in order and its Route v4 drives an order as it is, both for lorries. */
export function createVietmapRoutes({ key, spend, onProblem, fetch: send = fetch }: VietmapOptions): RoutingProvider {
  /** Busy or silent is worth one more try, which is paid for again. */
  async function request(api: 'tsp' | 'route', points: readonly Coordinates[], options: Record<string, string>, transactions: number): Promise<Path> {
    const query = new URLSearchParams({ apikey: key, vehicle: 'truck', points_encoded: 'true', ...options });
    for (const { lat, lng } of points) query.append('point', `${lat},${lng}`);
    for (let attempt = 1; ; attempt += 1) {
      await spend(transactions);
      const response = await send(`${ENDPOINT}/${api}/v4?${query}`, { signal: AbortSignal.timeout(TIMEOUT_MS) }).catch(() => undefined);
      if (response?.ok) {
        const answer = answerSchema.safeParse(await response.json().catch(() => undefined));
        const path = answer.data?.paths[0];
        if (answer.data?.code === 'OK' && path) return path;
        const { code, messages } = answer.data ?? { code: 'UNREADABLE', messages: '' };
        if (NOT_JOINED.test(String(messages))) throw new NotJoinedError();
        if (NO_ROAD_CODES.includes(code) || NO_ROAD.test(String(messages))) throw new NoRouteError();
        // The code only: the words may repeat where the customers are.
        onProblem?.({ status: response.status, reason: code });
        throw new ApiError(code === 'OVER_DAILY_LIMIT' ? 'PROVIDER_QUOTA' : 'PROVIDER_UNAVAILABLE', code === 'OVER_DAILY_LIMIT' ? USED_UP : DOWN);
      }
      onProblem?.({ status: response?.status });
      if (response?.status === 423) throw new ApiError('PROVIDER_QUOTA', USED_UP);
      const passing = !response || response.status === 429 || response.status >= 500;
      if (!passing) throw new ApiError('PROVIDER_UNAVAILABLE', REFUSED);
      if (attempt === 2) throw new ApiError('PROVIDER_UNAVAILABLE', DOWN);
    }
  }

  async function measure(path: readonly Coordinates[]): Promise<RouteLeg[]> {
    const answer = await request('route', path, { capacity: String(GROSS_WEIGHT_KG) }, Math.floor(path.length / 5) + 1).catch((error: unknown) => {
      if (error instanceof NotJoinedError && path.length > 2) return null;
      throw error;
    });
    if (!answer) {
      const middle = Math.floor(path.length / 2);
      return [...(await measure(path.slice(0, middle + 1))), ...(await measure(path.slice(middle)))];
    }
    const legs = legsOf(answer);
    if (legs.length !== path.length - 1) throw new ApiError('PROVIDER_UNAVAILABLE', DOWN);
    return legs;
  }

  return {
    maxPoints: 30,
    measure,
    async order(start, points, end) {
      if (points.length < 2) return { sequence: points.map((_, i) => i), legs: await measure([start, ...points, end]) };
      const round = samePlace(start, end);
      const all = round ? [start, ...points] : [start, ...points, end];
      const ends: Record<string, string> = round ? { roundtrip: 'true', sources: 'first' } : { roundtrip: 'false', sources: 'first', destinations: 'last' };
      const answer = await request('tsp', all, ends, all.length).catch((error: unknown) => {
        // No stop is to blame, so nobody should be told to take one out.
        throw error instanceof NotJoinedError ? new ApiError('PROVIDER_UNAVAILABLE', DOWN) : error;
      });
      const order = answer.points_order;
      const sequence = order.slice(1, -1).map((i) => i - 1);
      const legs = legsOf(answer);
      const whole = order[0] === 0 && order.at(-1) === (round ? 0 : points.length + 1) && sequence.length === points.length;
      const eachOnce = new Set(sequence).size === points.length && sequence.every((i) => i >= 0 && i < points.length);
      if (!whole || !eachOnce || legs.length !== points.length + 1) throw new ApiError('PROVIDER_UNAVAILABLE', DOWN);
      return { sequence, legs };
    },
  };
}
