import { z } from 'zod';
import { customerRowSchema, invoiceRowSchema, MAX_IMPORT_ROWS } from './kiotviet.ts';

export const importKindSchema = z.enum(['customers', 'invoices']);
export type ImportKind = z.infer<typeof importKindSchema>;

/** What happens to one customer or invoice of the file. */
export const importOutcomeSchema = z.enum([
  'new',
  'updated',
  'unchanged',
  /** Was waiting here, cancelled in KiotViet. */
  'cancelled',
  /** Cancelled in KiotViet and never imported. */
  'already-cancelled',
  'rejected',
]);
export type ImportOutcome = z.infer<typeof importOutcomeSchema>;

export const importWarningSchema = z.enum([
  'new-customer',
  'no-location',
  'no-link',
  'other-address',
  'phone-fixed',
  'phone-odd',
  'same-phone',
  'region-unknown',
  /** KiotViet changed an invoice that is already on the road or delivered. */
  'not-changed',
]);
export type ImportWarning = z.infer<typeof importWarningSchema>;

export const importItemSchema = z.object({
  row: z.int(),
  /** Code in KiotViet; the key of an answer to `question`. */
  code: z.string(),
  name: z.string(),
  outcome: importOutcomeSchema,
  /** Why it was rejected or what will change, in words. */
  detail: z.string(),
  warnings: z.array(importWarningSchema),
  /** Needs a yes or no before it can be imported. */
  question: z.object({ text: z.string(), yes: z.string(), no: z.string() }).nullable(),
});
export type ImportItem = z.infer<typeof importItemSchema>;

export const importPreviewSchema = z.object({ items: z.array(importItemSchema) });

const commit = { fileName: z.string().trim().min(1).max(200), answers: z.record(z.string(), z.boolean()) };
const rows = <Row extends z.ZodType>(schema: Row) => z.array(schema).min(1).max(MAX_IMPORT_ROWS);
export const customerPreviewInputSchema = z.object({ rows: rows(customerRowSchema) });
export const invoicePreviewInputSchema = z.object({ rows: rows(invoiceRowSchema) });
export const customerImportInputSchema = customerPreviewInputSchema.extend(commit);
export const invoiceImportInputSchema = invoicePreviewInputSchema.extend(commit);

export const importSummarySchema = z.object({
  id: z.uuid(),
  kind: importKindSchema,
  fileName: z.string(),
  by: z.string(),
  at: z.iso.datetime(),
  undone: z.boolean(),
  counts: z.partialRecord(importOutcomeSchema, z.int()),
  newCustomers: z.int(),
});
export type ImportSummary = z.infer<typeof importSummarySchema>;

/** Records that were used or changed since the import stay. */
export const undoResultSchema = z.object({ removed: z.int(), kept: z.int() });

export const resolveLinksResultSchema = z.object({
  located: z.int(),
  failed: z.int(),
  conflicts: z.int(),
  remaining: z.int(),
});
