import { z } from 'zod';
import { FAIL_REASONS } from './delivery-events.ts';
import { tripStatusSchema } from './trips.ts';
import { addDays } from './vietnam-time.ts';

/** A quarter: enough to look back, and small enough to answer at once. */
export const MAX_REPORT_DAYS = 92;

export const reportQuerySchema = z
  .object({
    /** Days of the trips, both included. */
    from: z.iso.date(),
    to: z.iso.date(),
    driverId: z.uuid().optional(),
  })
  .refine(({ from, to }) => from <= to, { path: ['to'], message: 'Ngày cuối phải sau ngày đầu.' })
  .refine(({ from, to }) => to < addDays(from, MAX_REPORT_DAYS), { path: ['to'], message: `Chọn tối đa ${MAX_REPORT_DAYS} ngày.` });
export type ReportQuery = z.infer<typeof reportQuerySchema>;

/** Invoices, never stops: three papers for one shop are three. */
export const deliveryCountsSchema = z.object({
  total: z.int(),
  delivered: z.int(),
  /** Brought back to the warehouse. */
  failed: z.int(),
  /** Was to be tried again on the same trip, and was not. */
  retry: z.int(),
  rescheduled: z.int(),
  /** Left for another day by the driver's own choice, so neither delivered nor failed. */
  postponed: z.int(),
  /** Nobody said anything about it. */
  open: z.int(),
});
export type DeliveryCounts = z.infer<typeof deliveryCountsSchema>;

/** Everything a customer should have got and did not. */
export const undelivered = ({ failed, retry, rescheduled, open }: DeliveryCounts) => failed + retry + rescheduled + open;

export const deliveryReportSchema = z.object({
  /** Each invoice once, even if it went along on several trips of these days. */
  counts: deliveryCountsSchema,
  /** Why the undelivered ones were not delivered, most frequent first. */
  reasons: z.array(z.object({ reason: z.enum(FAIL_REASONS), times: z.int() })),
  needsReview: z.int(),
  /** Newest first. Here an invoice counts on every trip that carried it. */
  trips: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      date: z.iso.date(),
      status: tripStatusSchema,
      driver: z.object({ id: z.uuid(), name: z.string() }),
      counts: deliveryCountsSchema,
    }),
  ),
});
export type DeliveryReport = z.infer<typeof deliveryReportSchema>;
