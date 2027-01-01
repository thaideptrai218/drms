'use client';

import { tripDetailSchema } from '@drms/shared';
import { useParams } from 'next/navigation';
import { ScanScreen } from '@/components/scan/scan-screen';
import { LoadState } from '@/components/ui/load-state';
import { useResource } from '@/lib/use-resource';

export default function ScanPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, retry } = useResource(`/trips/${id}`, tripDetailSchema);
  const closed = data && !data.canEdit && 'Chuyến này không thêm hóa đơn được nữa.';
  if (!data || closed) return <LoadState title="Quét hóa đơn" back={`/chuyen/${id}`} error={error ?? (closed || undefined)} retry={retry} />;
  return <ScanScreen trip={data} />;
}
