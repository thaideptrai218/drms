/** Vietnam has no daylight saving time, so the offset is fixed. */
const OFFSET_MS = 7 * 3_600_000;
const DAY_MS = 86_400_000;

/** The date in Vietnam, as "2027-01-02". */
export const vietnamDate = (at: Date) => new Date(at.getTime() + OFFSET_MS).toISOString().slice(0, 10);

export const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** "02/01" or, in another year than `today`, "02/01/2026". */
export function formatDate(date: string, today: string) {
  const [year, month, day] = date.split('-');
  return today.startsWith(year!) ? `${day}/${month}` : `${day}/${month}/${year}`;
}

/**
 * Date of a spreadsheet cell. Cells hold the clock time of the shop without a zone, which the
 * reader returns as if it were UTC; text and day numbers appear when the column was edited by hand.
 */
export function readCellDate(value: unknown): string | null {
  const iso = (date: Date) => (Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10));
  if (value instanceof Date) return iso(value);
  if (typeof value === 'number') return value > 20_000 && value < 80_000 ? iso(new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * DAY_MS)) : null;
  if (typeof value !== 'string') return null;
  const match = /^\s*(\d{1,2})[/-](\d{1,2})[/-](\d{4})/.exec(value);
  const text = match ? `${match[3]}-${match[2]!.padStart(2, '0')}-${match[1]!.padStart(2, '0')}` : /^\s*(\d{4}-\d{2}-\d{2})(?!\d)/.exec(value)?.[1];
  if (!text) return null;
  // Rejects 31/02, which Date would move to March.
  return iso(new Date(`${text}T00:00:00Z`)) === text ? text : null;
}
