import { z } from 'zod';

/** Monday is 1 and Sunday 7. */
export const WEEKDAYS = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'] as const;
export const weekdaysSchema = z.array(z.int().min(1).max(7)).max(7);

export const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay() || 7;

/** One day that differs from the weekly rule. */
export const calendarDayInputSchema = z
  .object({
    date: z.iso.date('Chọn ngày.'),
    /** Null is the whole warehouse. */
    regionId: z.uuid().nullable(),
    kind: z.enum(['off', 'extra']),
    note: z.string().trim().max(100, 'Ghi chú dài tối đa 100 ký tự.'),
  })
  .refine(({ kind, regionId }) => kind === 'off' || regionId, { path: ['regionId'], message: 'Chọn khu vực giao thêm.' });
export const calendarDaySchema = calendarDayInputSchema.safeExtend({ id: z.uuid() });
export type CalendarDay = z.infer<typeof calendarDaySchema>;

/** Which regions are due on a day. What was said about one region beats what was said about all. */
export function plannedOn(date: string, regions: readonly { id: string; weekdays: readonly number[] }[], days: readonly CalendarDay[]) {
  const special = days.filter((day) => day.date === date);
  const closed = special.find(({ regionId }) => !regionId);
  const due = regions.filter(({ id, weekdays }) => {
    const own = special.find(({ regionId }) => regionId === id);
    return own ? own.kind === 'extra' : !closed && weekdays.includes(weekdayOf(date));
  });
  return { closed: closed ? { note: closed.note } : null, regionIds: due.map(({ id }) => id) };
}
