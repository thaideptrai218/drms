import { normalizeName } from '@drms/shared';
import { type AnyColumn, like, or, sql } from 'drizzle-orm';

/** What a customer can be found by. */
export const searchKey = (fields: { code: string | null; name: string; phone: string; address: string }) =>
  normalizeName([fields.name, fields.code, fields.phone, fields.address].join(' '));

/** Matches any part of the text, ignoring case and accents. `column` holds normalized text. */
export function matches(column: AnyColumn, typed: string) {
  const contains = (text: string) => like(sql`lower(${column})`, `%${text.replace(/[\\%_]/g, '\\$&')}%`);
  // Phone numbers are stored without the spaces and dots people type; "543.01" may also be an invoice.
  return /^[\d\s.]+$/.test(typed) ? or(contains(typed.replace(/[\s.]/g, '')), contains(typed.trim())) : contains(normalizeName(typed));
}

/** Keeps a bulk insert below the parameter limit of PostgreSQL. */
export async function inChunks<T>(rows: readonly T[], run: (chunk: T[]) => Promise<unknown>) {
  for (let at = 0; at < rows.length; at += 1_000) await run(rows.slice(at, at + 1_000));
}
