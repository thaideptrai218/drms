import { addDays, formatDate } from '@drms/shared';

export const formatTripDay = (date: string, today: string) => (date === today ? 'Hôm nay' : date === addDays(today, 1) ? 'Ngày mai' : formatDate(date, today));
