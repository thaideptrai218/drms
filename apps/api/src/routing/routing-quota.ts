import { DEFAULT_CAP } from '@drms/shared';
import { and, eq, lt, sql } from 'drizzle-orm';
import type { Tx } from '../auth/with-actor.ts';
import type { Db } from '../db/client.ts';
import { routingSettings, routingUsage } from '../db/schema/index.ts';
import { ApiError } from '../http/api-error.ts';

/** Google starts a new month at midnight in California. */
const pacificMonth = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit' });
export const quotaMonth = (now: Date) => pacificMonth.format(now).slice(0, 7);

/** Requests sent this month and how many are allowed. */
export async function readUsage(tx: Tx | Db, now = new Date()) {
  const month = quotaMonth(now);
  const [used] = await tx.select().from(routingUsage).where(eq(routingUsage.month, month));
  const [settings] = await tx.select().from(routingSettings);
  return { month, requests: used?.requests ?? 0, cap: settings?.monthlyCap ?? DEFAULT_CAP };
}

/**
 * Takes one request from the month before it is sent, in its own transaction, so that many people
 * at once cannot go over and a failed trip still counts what Google has counted.
 */
export async function spendRequest(db: Db, now = new Date()) {
  const { month, cap } = await readUsage(db, now);
  await db.insert(routingUsage).values({ month }).onConflictDoNothing();
  const [taken] = await db
    .update(routingUsage)
    .set({ requests: sql`${routingUsage.requests} + 1` })
    .where(and(eq(routingUsage.month, month), lt(routingUsage.requests, cap)))
    .returning({ requests: routingUsage.requests });
  if (!taken) throw new ApiError('PROVIDER_QUOTA', 'Tháng này đã hết lượt xếp đường miễn phí. Tự xếp thứ tự rồi vẫn đi được.');
}
