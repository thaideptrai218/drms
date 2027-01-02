import { z } from 'zod';
import { coordinatesSchema } from './coordinates.ts';

/**
 * What happened to one invoice at the door. `pending` takes an earlier result back, `retry_end`
 * means: again at the end of this trip. `postponed` is the driver's own choice and no failure.
 */
export const OUTCOMES = ['delivered', 'failed', 'retry_end', 'rescheduled', 'postponed', 'pending'] as const;
export type Outcome = (typeof OUTCOMES)[number];

export const FAIL_REASONS = ['absent', 'no_answer', 'other_day', 'refused', 'no_access', 'other'] as const;
export type FailReason = (typeof FAIL_REASONS)[number];
export const FAIL_REASON: Record<FailReason, string> = {
  absent: 'Khách vắng',
  no_answer: 'Không nghe máy',
  other_day: 'Khách đổi hẹn',
  refused: 'Từ chối nhận',
  no_access: 'Xe không vào được',
  other: 'Lý do khác',
};

const outcomeFields = z.object({
  outcome: z.enum(OUTCOMES),
  /** Why it was not delivered. */
  reason: z.enum(FAIL_REASONS).nullable(),
  /** The new day, only for `rescheduled` and `postponed`. */
  date: z.iso.date().nullable(),
});
type OutcomeFields = z.infer<typeof outcomeFields>;
const NO_REASON: readonly Outcome[] = ['delivered', 'postponed', 'pending'];
const needsReason = ({ outcome, reason }: OutcomeFields) => NO_REASON.includes(outcome) === (reason === null);
const needsDate = ({ outcome, date }: OutcomeFields) => (outcome === 'rescheduled' || outcome === 'postponed') === (date !== null);

/** Made on the phone, kept there until the server has it, and never changed afterwards. */
export const deliveryEventSchema = z
  .object({
    /** Chosen by the phone, so that sending twice counts once. */
    id: z.uuid(),
    invoiceId: z.uuid(),
    ...outcomeFields.shape,
    /** The trip a postponed invoice should go to. Without one, or when that trip has left, it waits for its day. */
    moveTo: z.uuid().optional(),
    /** The result this one corrects; null for a first result. */
    replaces: z.uuid().nullable(),
    /** Clock of the phone, which may be wrong; the server adds its own. */
    at: z.iso.datetime(),
    gps: z.object({ ...coordinatesSchema.shape, accuracyM: z.number().min(0) }).nullable(),
    gpsProblem: z.enum(['denied', 'unavailable']).nullable(),
  })
  .refine(needsReason, { path: ['reason'], message: 'Chọn lý do.' })
  .refine(needsDate, { path: ['date'], message: 'Chọn ngày hẹn.' })
  .refine(({ outcome, moveTo }) => !moveTo || outcome === 'postponed', { path: ['moveTo'] });
export type DeliveryEvent = z.infer<typeof deliveryEventSchema>;

/** The result that counts now for one invoice in one trip. */
export const invoiceResultSchema = z.object({
  eventId: z.uuid(),
  ...outcomeFields.shape,
  at: z.iso.datetime(),
});
export type InvoiceResult = z.infer<typeof invoiceResultSchema>;
export type Results = Record<string, InvoiceResult>;

/** `same`: said before. `conflict`: contradicts what is known, so a person has to decide. */
export type Verdict = 'applied' | 'same' | 'conflict';

/** Nothing left to do for this invoice in this trip. */
export const isSettled = (result: InvoiceResult | undefined) => result !== undefined && result.outcome !== 'pending' && result.outcome !== 'retry_end';

/** The one rule for what an event does, on the phone and on the server alike. */
export function applyEvent(current: InvoiceResult | undefined, event: DeliveryEvent): { verdict: Verdict; result: InvoiceResult | undefined } {
  const { id: eventId, outcome, reason, date, at } = event;
  const next = { eventId, outcome, reason, date, at };
  const expected = event.replaces ? current?.eventId === event.replaces : !isSettled(current);
  if (expected) return { verdict: 'applied', result: next };
  const same = current?.outcome === outcome && current.date === date;
  return { verdict: same ? 'same' : 'conflict', result: current };
}

/** Results with events the server does not have yet, in the order they were made. */
export function applyEvents(results: Results, events: readonly DeliveryEvent[]): Results {
  const next = { ...results };
  for (const event of events) {
    const { result } = applyEvent(next[event.invoiceId], event);
    if (result) next[event.invoiceId] = result;
  }
  return next;
}

export const recordedEventSchema = z.object({
  /** `conflict` and `late` are kept by the server too, and wait for an admin. */
  verdict: z.enum(['applied', 'same', 'conflict', 'late']),
});
export type RecordedVerdict = z.infer<typeof recordedEventSchema>['verdict'];

/** An admin decides what counts, after a conflict or when the phone is lost. */
export const officeResultSchema = z
  .object({
    invoiceId: z.uuid(),
    ...outcomeFields.shape,
    why: z.string().trim().min(1, 'Nhập lý do ghi hộ hoặc sửa.').max(300),
  })
  .refine(needsReason, { path: ['reason'], message: 'Chọn lý do.' })
  .refine(needsDate, { path: ['date'], message: 'Chọn ngày hẹn.' })
  .refine(({ outcome }) => outcome !== 'postponed', { path: ['outcome'], message: 'Chỉ người giao để hóa đơn sang hôm khác.' });
export type OfficeResult = z.infer<typeof officeResultSchema>;

/** One line of an invoice's history. */
export const eventHistorySchema = z.object({
  id: z.uuid(),
  ...outcomeFields.shape,
  verdict: recordedEventSchema.shape.verdict,
  trip: z.object({ id: z.uuid(), name: z.string() }),
  by: z.string(),
  /** Entered by an admin and not by the person at the door. */
  office: z.boolean(),
  why: z.string().nullable(),
  at: z.iso.datetime(),
  receivedAt: z.iso.datetime(),
  hasGps: z.boolean(),
});
export type EventHistory = z.infer<typeof eventHistorySchema>;

export const reviewSchema = z.object({
  invoiceId: z.uuid(),
  code: z.string(),
  customer: z.string(),
  /** An admin has decided. */
  settled: z.boolean(),
  /** The trip the results are about. */
  trip: z.object({ id: z.uuid(), name: z.string() }),
  events: z.array(eventHistorySchema),
});
export type Review = z.infer<typeof reviewSchema>;
export const reviewsSchema = z.array(reviewSchema);
export const reviewQuerySchema = z.object({ state: z.enum(['open', 'settled']).default('open') });
export const historySchema = z.array(eventHistorySchema);
