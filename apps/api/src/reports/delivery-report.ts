import { type DeliveryCounts, type DeliveryReport, FAIL_REASON, type FailReason, type Outcome, type ReportQuery, type TripStatus, writeCsv } from '@drms/shared';
import { and, asc, desc, eq, gte, inArray, lte } from 'drizzle-orm';
import type { Actor, Tx } from '../auth/with-actor.ts';
import { customers, deliveryEvents, invoices, tripInvoices, trips, users } from '../db/schema/index.ts';
import { isCarried } from '../trips/trip-items.ts';

/** One invoice on one trip, with what came of it there. */
export interface Attempt {
  trip: { id: string; name: string; date: string; status: TripStatus; driver: { id: string; name: string } };
  invoiceId: string;
  code: string;
  customer: string;
  needsReview: boolean;
  outcome: Outcome | null;
  reason: FailReason | null;
  date: string | null;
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
      date: deliveryEvents.date,
    })
    .from(deliveryEvents)
    .innerJoin(trips, eq(trips.id, deliveryEvents.tripId))
    .where(and(wanted, eq(deliveryEvents.verdict, 'applied')))
    .orderBy(asc(deliveryEvents.tripId), asc(deliveryEvents.invoiceId), desc(deliveryEvents.seq));
  const results = new Map(events.map((event) => [`${event.tripId} ${event.invoiceId}`, event]));
  const rows = await tx
    .select({ trip: trips, driver: { id: users.id, name: users.name }, invoiceId: tripInvoices.invoiceId, code: invoices.code, customer: customers.name, needsReview: invoices.needsReview })
    .from(trips)
    .innerJoin(users, eq(users.id, trips.assigneeId))
    .innerJoin(tripInvoices, and(eq(tripInvoices.tripId, trips.id), isCarried))
    .innerJoin(invoices, eq(invoices.id, tripInvoices.invoiceId))
    .innerJoin(customers, eq(customers.id, invoices.customerId))
    .where(wanted)
    .orderBy(desc(trips.date), desc(trips.startedAt), asc(invoices.code));
  return rows.map(({ trip: { id, name, date, status }, driver, ...invoice }) => {
    const result = results.get(`${id} ${invoice.invoiceId}`);
    return { trip: { id, name, date, status, driver }, ...invoice, outcome: result?.outcome ?? null, reason: result?.reason ?? null, date: result?.date ?? null };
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

const RESULT: Record<keyof Omit<DeliveryCounts, 'total'>, string> = {
  delivered: 'Đã giao',
  failed: 'Mang về kho',
  retry: 'Giao lại cuối tuyến, chưa xong',
  rescheduled: 'Hẹn ngày khác',
  postponed: 'Để hôm khác',
  open: 'Chưa có kết quả',
};

/** One line per invoice and trip, for a spreadsheet. Without phone numbers and addresses. */
export async function writeDeliveryCsv(tx: Tx, actor: Actor, query: ReportQuery) {
  const attempts = await readAttempts(tx, actor, query);
  return writeCsv([
    ['Ngày chuyến', 'Chuyến', 'Người giao', 'Mã hóa đơn', 'Khách', 'Kết quả', 'Lý do', 'Ngày hẹn', 'Cần đối chiếu'],
    ...attempts.map(({ trip, code, customer, outcome, reason, date, needsReview }) => [
      ...[trip.date, trip.name, trip.driver.name, code, customer, RESULT[KIND[outcome ?? 'pending']]],
      ...[reason ? FAIL_REASON[reason] : '', date ?? '', needsReview ? 'Có' : ''],
    ]),
  ]);
}
