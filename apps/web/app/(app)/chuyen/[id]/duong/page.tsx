'use client';

import { MAX_STOPS, tripDetailSchema } from '@drms/shared';
import { useParams } from 'next/navigation';
import { Suspense } from 'react';
import { RouteScreen } from '@/components/route-editor/route-screen';
import { ButtonLink } from '@/components/ui/button';
import { LoadState } from '@/components/ui/load-state';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { useResource } from '@/lib/use-resource';

export default function RoutePage() {
  const { id } = useParams<{ id: string }>();
  const { data: trip, error, retry } = useResource(`/trips/${id}`, tripDetailSchema);
  const back = `/chuyen/${id}`;
  if (!trip) return <LoadState title="Lộ trình" back={back} error={error} retry={retry} />;
  const missing = trip.items.find((item) => !item.location);
  const problem = !trip.canEdit
    ? 'Chuyến này không sửa lộ trình được nữa.'
    : !trip.items.length
      ? 'Chuyến chưa có hóa đơn nào. Thêm hóa đơn rồi xếp đường.'
      : missing
        ? `${missing.name} chưa có tọa độ. Thêm tọa độ, hoặc bỏ khỏi chuyến.`
        : trip.stops > MAX_STOPS
          ? `Chuyến có ${trip.stops} điểm, tối đa ${MAX_STOPS}. Chuyển bớt sang chuyến khác theo khu vực.`
          : !trip.depot?.location
            ? 'Chưa có vị trí kho. Nhờ quản trị thêm trong Cài đặt, Kho.'
            : undefined;
  if (problem || !trip.depot?.location) {
    return (
      <>
        <ScreenHeader title="Lộ trình" back={back} />
        <div className="scroll pad">
          <Notice icon="warn">{problem}</Notice>
        </div>
        <div className="dock">
          <ButtonLink href={back}>Mở chuyến</ButtonLink>
        </div>
      </>
    );
  }
  return (
    <Suspense>
      <RouteScreen trip={trip} depot={{ name: trip.depot.name, location: trip.depot.location }} />
    </Suspense>
  );
}
