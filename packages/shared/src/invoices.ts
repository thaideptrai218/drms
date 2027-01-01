import { z } from 'zod';
import { invoiceStatusSchema } from './customers.ts';
import { completeInvoiceCode } from './kiotviet.ts';
import { versionedSchema } from './version.ts';

export const invoiceInputSchema = z.object({
  customerId: z.uuid('Chọn khách.'),
  code: z
    .string()
    .transform(completeInvoiceCode)
    .pipe(z.string().min(1, 'Nhập mã hóa đơn.').max(50, 'Mã hóa đơn dài tối đa 50 ký tự.')),
  note: z.string().trim().max(1_000, 'Phần ghi chú dài tối đa 1000 ký tự.'),
});
export type InvoiceInput = z.infer<typeof invoiceInputSchema>;
/** `tripId` puts the new invoice straight into a trip. */
export const newInvoiceInputSchema = invoiceInputSchema.extend({ tripId: z.uuid().nullable().optional() });

export const invoiceListItemSchema = z.object({
  id: z.uuid(),
  code: z.string(),
  status: invoiceStatusSchema,
  date: z.iso.date(),
  customerId: z.uuid(),
  name: z.string(),
  region: z.string(),
  hasLocation: z.boolean(),
  photo: z.string().nullable(),
  /** Sent to another address than the customer's own. */
  otherAddress: z.string().nullable(),
  /** The trip that has it now. */
  trip: z.object({ id: z.uuid(), name: z.string(), holder: z.string() }).nullable(),
});
export type InvoiceListItem = z.infer<typeof invoiceListItemSchema>;

export const invoiceListSchema = z.object({
  items: z.array(invoiceListItemSchema),
  total: z.int(),
  counts: z.record(invoiceStatusSchema, z.int()),
  /** Left out because they are older than the days shown. */
  older: z.int(),
});

/** Older invoices are hidden until asked for. */
export const RECENT_DAYS = 7;

export const invoiceDetailSchema = z.object({
  ...invoiceListItemSchema.shape,
  note: z.string(),
  source: z.enum(['kiotviet', 'manual']),
  reason: z.string().nullable(),
  recipient: z.object({ name: z.string(), phone: z.string(), address: z.string() }),
  ...versionedSchema.shape,
});
export type InvoiceDetail = z.infer<typeof invoiceDetailSchema>;

/** Moves between "waiting" and "will not be delivered"; trips own every other status. */
export const invoiceStatusInputSchema = z
  .object({
    ids: z.array(z.uuid()).min(1).max(500),
    status: z.enum(['waiting', 'not_needed', 'cancelled']),
    reason: z.string().trim().max(300),
  })
  .refine((input) => input.status !== 'cancelled' || input.reason, { path: ['reason'], message: 'Nhập lý do hủy.' });
export const invoiceStatusResultSchema = z.object({ changed: z.int(), skipped: z.int() });
