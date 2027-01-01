'use client';

import { tripDetailSchema } from '@drms/shared';
import { useParams } from 'next/navigation';
import { TripForm } from '@/components/trips/trip-form';
import { LoadState } from '@/components/ui/load-state';
import { useResource } from '@/lib/use-resource';

export default function EditTripPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, retry } = useResource(`/trips/${id}`, tripDetailSchema);
  const closed = data && !data.canEdit && 'Chuyến này không sửa được nữa.';
  if (!data || closed) return <LoadState title="Sửa chuyến" back={`/chuyen/${id}`} error={error ?? (closed || undefined)} retry={retry} />;
  return <TripForm trip={data} />;
}
