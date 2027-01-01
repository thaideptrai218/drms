import type { DeliveryCounts, DeliveryReport, FailReason, Outcome, ReportQuery, TripStatus } from '@drms/shared';
import { and, asc, desc, eq, gte, inArray, lte } from 'drizzle-orm';
import type { Actor, Tx } from '../auth/with-actor.ts';
import { deliveryEvents, invoices, tripInvoices, trips, users } from '../db/schema/index.ts';
import { isCarried } from '../trips/trip-items.ts';

/** One invoice on one trip, with what came of it there. */
export interface Attempt {
  trip: { id: string; name: string; date: string; status: TripStatus; driver: { id: string; name: string } };
  invoiceId: string;
  needsReview: boolean;
  outcome: Outcome | null;
  reason: FailReason | null;
}

const KIND = { delivered: 'delivered', failed: 'failed', retry_end: 'retry', rescheduled: 'rescheduled', postponed: 'postponed', pending: 'open' } as const;
const none = (): DeliveryCounts => ({ total: 0, delivered: 0, failed: 0, retry: 0, rescheduled: 0, postponed: 0, open: 0 });

function count(attempts: Iterable<Attempt>) {
  const counts = none();
  for (const { outcome } of attempts) {
    counts.total += 1;
    counts[KIND[outcome ?? 'pending']] += 1;
  }
  return counts;
}

/** Trips that have left, on the days and for the person asked about. Drivers see only their own. */
export async function readAttempts(tx: Tx, actor: Actor, { from, to, driverId }: ReportQuery): Promise<Attempt[]> {
  const holder = actor.role === 'driver' ? actor.id : driverId;
  const wanted = and(
    eq(trips.orgId, actor.orgId),
    inArray(trips.status, ['running', 'done']),
    gte(trips.date, from),
    lte(trips.date, to),
    holder ? eq(trips.assigneeId, holder) : undefined,
  );
  const events = await tx
    .selectDistinctOn([deliveryEvents.tripId, deliveryEvents.invoiceId], {
      tripId: deliveryEvents.tripId,
      invoiceId: deliveryEvents.invoiceId,
      outcome: deliveryEvents.outcome,
      reason: deliveryEvents.reason,
    })
    .from(deliveryEvents)
    .innerJoin(trips, eq(trips.id, deliveryEvents.tripId))
    .where(and(wanted, eq(deliveryEvents.verdict, 'applied')))
    .orderBy(asc(deliveryEvents.tripId), asc(deliveryEvents.invoiceId), desc(deliveryEvents.seq));
  const results = new Map(events.map((event) => [`${event.tripId} ${event.invoiceId}`, event]));
  const rows = await tx
    .select({ trip: trips, driver: { id: users.id, name: users.name }, invoiceId: tripInvoices.invoiceId, needsReview: invoices.needsReview })
    .from(trips)
    .innerJoin(users, eq(users.id, trips.assigneeId))
    .innerJoin(tripInvoices, and(eq(tripInvoices.tripId, trips.id), isCarried))
    .innerJoin(invoices, eq(invoices.id, tripInvoices.invoiceId))
    .where(wanted)
    .orderBy(desc(trips.date), desc(trips.startedAt), asc(invoices.code));
  return rows.map(({ trip: { id, name, date, status }, driver, invoiceId, needsReview }) => {
    const result = results.get(`${id} ${invoiceId}`);
    return { trip: { id, name, date, status, driver }, invoiceId, needsReview, outcome: result?.outcome ?? null, reason: result?.reason ?? null };
  });
}

export async function readDeliveryReport(tx: Tx, actor: Actor, query: ReportQuery): Promise<DeliveryReport> {
  const attempts = await readAttempts(tx, actor, query);
  const byTrip = new Map<string, Attempt[]>();
  for (const attempt of attempts) byTrip.set(attempt.trip.id, [...(byTrip.get(attempt.trip.id) ?? []), attempt]);
  // Newest first, so the first one found is the last attempt; a delivery on any trip beats it.
  const final = new Map<string, Attempt>();
  for (const attempt of attempts) {
    if (!final.has(attempt.invoiceId) || attempt.outcome === 'delivered') final.set(attempt.invoiceId, attempt);
  }
  const reasons = new Map<FailReason, number>();
  for (const { reason } of final.values()) if (reason) reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
  return {
    counts: count(final.values()),
    reasons: [...reasons].map(([reason, times]) => ({ reason, times })).sort((a, b) => b.times - a.times),
    needsReview: [...final.values()].filter(({ needsReview }) => needsReview).length,
    trips: [...byTrip.values()].map((each) => ({ ...each[0]!.trip, counts: count(each) })),
  };
}
