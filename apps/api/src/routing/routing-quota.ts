import { DEFAULT_CAP, vietnamDate } from '@drms/shared';
import { and, eq, lte, sql } from 'drizzle-orm';
import type { Tx } from '../auth/with-actor.ts';
import type { Db } from '../db/client.ts';
import { routingSettings, routingUsage } from '../db/schema/index.ts';
import { ApiError } from '../http/api-error.ts';

/** The month in Vietnam. */
export const quotaMonth = (now: Date) => vietnamDate(now).slice(0, 7);

/** Transactions spent this month and how many are allowed. */
export async function readUsage(tx: Tx | Db, now = new Date()) {
  const month = quotaMonth(now);
  const [used] = await tx.select().from(routingUsage).where(eq(routingUsage.month, month));
  const [settings] = await tx.select().from(routingSettings);
  return { month, requests: used?.requests ?? 0, cap: settings?.monthlyCap ?? DEFAULT_CAP };
}

/**
 * Takes the cost of a request from the month before it is sent, in its own transaction, so that many
 * people at once cannot go over and a failed trip still counts what the service has counted. `most`
 * stops a service that gives less for nothing than the cap allows.
 */
export async function spendRequest(db: Db, cost = 1, most = Number.POSITIVE_INFINITY) {
  const { month, cap } = await readUsage(db);
  const limit = Math.min(cap, most);
  await db.insert(routingUsage).values({ month }).onConflictDoNothing();
  const [taken] = await db
    .update(routingUsage)
    .set({ requests: sql`${routingUsage.requests} + ${cost}` })
    .where(and(eq(routingUsage.month, month), lte(routingUsage.requests, limit - cost)))
    .returning({ requests: routingUsage.requests });
  if (!taken) throw new ApiError('PROVIDER_QUOTA', 'Tháng này đã hết lượt xếp đường miễn phí. Tự xếp thứ tự rồi vẫn đi được.');
}
