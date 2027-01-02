import { z } from 'zod';

/** Transactions that VIETMAP gives for nothing. The app refuses to be set above it in a month. */
export const FREE_REQUESTS = 60_000;
/** About 380 times putting 25 stops in order. Low, because it is not certain that the gift comes back every month. */
export const DEFAULT_CAP = 10_000;
const WARN_AT = [95, 80, 50] as const;

export const routingCapSchema = z.object({
  cap: z.int('Nhập số nguyên.').min(0, 'Nhập từ 0 trở lên.').max(FREE_REQUESTS, `Tối đa ${FREE_REQUESTS} giao dịch, là mức VIETMAP cho miễn phí.`),
});

export const routingUsageSchema = z.object({
  /** Whether the server has a key at all. */
  ready: z.boolean(),
  /** Like 2027-01, in Vietnam. */
  month: z.string(),
  /** Transactions: VIETMAP counts stops, not questions. */
  requests: z.int(),
  cap: z.int(),
});
export type RoutingUsage = z.infer<typeof routingUsageSchema>;

/** The highest warning that was passed: 50, 80 or 95 per cent, 100 when nothing is left, otherwise 0. */
export function usageLevel({ requests, cap }: Pick<RoutingUsage, 'requests' | 'cap'>) {
  if (requests >= cap) return 100;
  return WARN_AT.find((level) => requests * 100 >= cap * level) ?? 0;
}
