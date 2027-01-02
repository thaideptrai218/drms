import { and, eq, lt, sql } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { routingUsage } from '../db/schema/index.ts';
import { ApiError } from '../http/api-error.ts';

/** Google gives 5,000 of these requests a month for free. The rest is kept as a margin. */
export const MONTHLY_CAP = 4_500;

/** Google starts a new month at midnight in California. */
const pacificMonth = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit' });
export const quotaMonth = (now: Date) => pacificMonth.format(now).slice(0, 7);

/**
 * Takes one request from the month before it is sent, in its own transaction, so that many people
 * at once cannot go over and a failed trip still counts what Google has counted.
 */
export async function spendRequest(db: Db, cap = MONTHLY_CAP, now = new Date()) {
  const month = quotaMonth(now);
  await db.insert(routingUsage).values({ month }).onConflictDoNothing();
  const [taken] = await db
    .update(routingUsage)
    .set({ requests: sql`${routingUsage.requests} + 1` })
    .where(and(eq(routingUsage.month, month), lt(routingUsage.requests, cap)))
    .returning({ requests: routingUsage.requests });
  if (!taken) throw new ApiError('PROVIDER_QUOTA', 'Tháng này đã hết lượt xếp đường miễn phí. Tự xếp thứ tự rồi vẫn đi được.');
}
