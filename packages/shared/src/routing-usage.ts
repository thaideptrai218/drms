import { z } from 'zod';

/** What Google gives for nothing in a month. The app refuses to be set above it, so it can never cost money. */
export const FREE_REQUESTS = 5_000;
/** The rest is a margin. */
export const DEFAULT_CAP = 4_500;
const WARN_AT = [95, 80, 50] as const;

export const routingCapSchema = z.object({
  cap: z.int('Nhập số nguyên.').min(0, 'Nhập từ 0 trở lên.').max(FREE_REQUESTS, `Tối đa ${FREE_REQUESTS} lượt, là mức Google cho miễn phí.`),
});

export const routingUsageSchema = z.object({
  /** Whether the server has a key at all. */
  ready: z.boolean(),
  /** Like 2027-01, in Google's own time zone. */
  month: z.string(),
  requests: z.int(),
  cap: z.int(),
});
export type RoutingUsage = z.infer<typeof routingUsageSchema>;

/** The highest warning that was passed: 50, 80 or 95 per cent, 100 when nothing is left, otherwise 0. */
export function usageLevel({ requests, cap }: Pick<RoutingUsage, 'requests' | 'cap'>) {
  if (requests >= cap) return 100;
  return WARN_AT.find((level) => requests * 100 >= cap * level) ?? 0;
}
