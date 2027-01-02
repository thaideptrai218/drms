import { FAIL_REASON, formatDate, type InvoiceResult, vietnamDate } from '@drms/shared';

export function resultText({ outcome, reason, date }: Pick<InvoiceResult, 'outcome' | 'reason' | 'date'>) {
  if (outcome === 'delivered') return 'Đã giao';
  if (outcome === 'pending') return 'Chưa giao';
  if (outcome === 'postponed') return `Để hôm khác, ${formatDate(date!, vietnamDate(new Date()))}`;
  const why = FAIL_REASON[reason!].toLowerCase();
  if (outcome === 'rescheduled') return `Hẹn giao ${formatDate(date!, vietnamDate(new Date()))}, ${why}`;
  return outcome === 'retry_end' ? `Giao lại cuối tuyến, ${why}` : `Mang về kho, ${why}`;
}

const time = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });
export const formatTime = (at: string) => time.format(new Date(at)).replace('-', '/');
