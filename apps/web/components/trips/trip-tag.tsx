import type { TripStatus } from '@drms/shared';

const LABEL: Record<TripStatus, string> = { draft: 'Chưa xếp đường', ready: 'Sẵn sàng đi', running: 'Đang giao', done: 'Đã xong', cancelled: 'Đã hủy' };

export const TripTag = ({ status, empty = false }: { status: TripStatus; empty?: boolean }) => (
  <b className={`tag ${status}`}>{status === 'draft' && empty ? 'Chưa có hóa đơn' : LABEL[status]}</b>
);
