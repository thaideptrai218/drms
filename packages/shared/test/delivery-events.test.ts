import { describe, expect, it } from 'vitest';
import { applyEvent, applyEvents, countResults, type DeliveryEvent, deliveryEventSchema, type DriverStop, type InvoiceResult, type Outcome, remainingStops } from '../src/index.ts';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
let n = 100;
const event = (outcome: Outcome, change: Partial<DeliveryEvent> = {}): DeliveryEvent => ({
  id: uuid((n += 1)),
  invoiceId: uuid(1),
  outcome,
  reason: outcome === 'delivered' || outcome === 'pending' ? null : 'absent',
  date: outcome === 'rescheduled' ? '2027-01-04' : null,
  replaces: null,
  at: '2027-01-02T03:00:00.000Z',
  gps: null,
  gpsProblem: 'denied',
  ...change,
});
const after = (...events: DeliveryEvent[]): InvoiceResult | undefined => applyEvents({}, events)[uuid(1)];

describe('applyEvent', () => {
  it.each(['delivered', 'failed', 'retry_end', 'rescheduled'] as const)('accepts %s for an invoice without a result', (outcome) => {
    expect(applyEvent(undefined, event(outcome))).toMatchObject({ verdict: 'applied', result: { outcome } });
  });
  it.each(['delivered', 'failed', 'retry_end', 'rescheduled'] as const)('accepts %s after "again at the end"', (outcome) => {
    expect(applyEvent(after(event('retry_end')), event(outcome)).verdict).toBe('applied');
  });
  it.each(['delivered', 'failed', 'rescheduled'] as const)('joins two phones that both say %s', (outcome) => {
    const first = after(event(outcome));
    expect(applyEvent(first, event(outcome))).toEqual({ verdict: 'same', result: first });
  });
  it.each([
    ['delivered', 'failed'],
    ['failed', 'delivered'],
    ['rescheduled', 'delivered'],
    ['delivered', 'retry_end'],
  ] as const)('does not let %s be overwritten by %s', (known, later) => {
    const first = after(event(known));
    expect(applyEvent(first, event(later))).toEqual({ verdict: 'conflict', result: first });
  });
  it('sees two different new days as a contradiction', () => {
    expect(applyEvent(after(event('rescheduled')), event('rescheduled', { date: '2027-01-09' })).verdict).toBe('conflict');
  });
  it('corrects the result it names, and only that one', () => {
    const wrong = event('delivered');
    const undo = event('pending', { replaces: wrong.id });
    expect(after(wrong, undo, event('failed'))).toMatchObject({ outcome: 'failed' });
    expect(applyEvent(after(wrong, undo, event('failed')), event('pending', { replaces: wrong.id })).verdict).toBe('conflict');
  });
});

it('wants a reason for what failed and a day for what was put off', () => {
  expect(deliveryEventSchema.safeParse(event('failed', { reason: null })).success).toBe(false);
  expect(deliveryEventSchema.safeParse(event('delivered', { reason: 'absent' })).success).toBe(false);
  expect(deliveryEventSchema.safeParse(event('rescheduled', { date: null })).success).toBe(false);
  expect(deliveryEventSchema.safeParse(event('rescheduled')).success).toBe(true);
});

describe('remainingStops', () => {
  const stop = (id: number, ...invoices: number[]) => ({ pointId: uuid(id), invoices: invoices.map((each) => ({ id: uuid(each), code: `HD${each}`, note: '' })) }) as DriverStop;
  const stops = [stop(11, 1), stop(12, 2, 3), stop(13, 4)];
  const names = (...events: DeliveryEvent[]) => remainingStops({ stops, placed: [] }, applyEvents({}, events)).map(({ pointId }) => Number(pointId.slice(-2)));

  it('leaves out what is done and keeps a stop until all its invoices are', () => {
    expect(names()).toEqual([11, 12, 13]);
    expect(names(event('delivered'), event('delivered', { invoiceId: uuid(2) }))).toEqual([12, 13]);
  });
  it('puts a stop to try again at the end, whatever the clock says', () => {
    const again = event('retry_end', { at: '1999-01-01T00:00:00.000Z' });
    expect(names(again)).toEqual([12, 13, 11]);
    const results = applyEvents({}, [again]);
    expect(remainingStops({ stops, placed: [again.id] }, results)[0]).toBe(stops[0]);
  });
  it('counts invoices and not stops', () => {
    const results = applyEvents({}, [event('delivered'), event('delivered', { invoiceId: uuid(2) }), event('failed', { invoiceId: uuid(3) })]);
    expect(countResults(stops, results)).toEqual({ total: 4, delivered: 2, back: 1, open: 1 });
  });
});
