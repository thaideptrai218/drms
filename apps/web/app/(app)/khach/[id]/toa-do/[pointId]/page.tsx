'use client';

import { type CustomerDetail, customerDetailSchema, type DeliveryPoint } from '@drms/shared';
import { useParams, useRouter } from 'next/navigation';
import { useRef } from 'react';
import { z } from 'zod';
import { readLocation } from '@/components/customers/customer-form';
import { CoordinatesField } from '@/components/form/coordinates-field';
import { FormScreen } from '@/components/form/form-screen';
import { LoadState } from '@/components/ui/load-state';
import { apiSend } from '@/lib/api-client';
import { useForm } from '@/lib/use-form';
import { useResource } from '@/lib/use-resource';

const formSchema = z.object({
  location: z.string().refine((text) => readLocation(text, ''), 'Chưa đọc được. Dán link Google Maps, hoặc hai số như 20.8245, 105.3391.'),
});

export default function LocationPage() {
  const { id, pointId } = useParams<{ id: string; pointId: string }>();
  const { data, error, retry } = useResource(`/customers/${id}`, customerDetailSchema);
  const point = data?.points.find((candidate) => candidate.id === pointId);
  if (!data || !point) {
    const missing = data && 'Không tìm thấy địa chỉ này. Quay lại rồi mở lại khách.';
    return <LoadState title="Tọa độ" back={`/khach/${id}`} error={error ?? missing} retry={retry} />;
  }
  return <LocationForm customer={data} point={point} />;
}

function LocationForm({ customer, point }: { customer: CustomerDetail; point: DeliveryPoint }) {
  const router = useRouter();
  const back = `/khach/${customer.id}`;
  const fromPhone = useRef('');
  const { text, form } = useForm({
    initial: { location: '' },
    schema: formSchema,
    toInput: (values) => values,
    submit: async ({ location }) => {
      await apiSend('PUT', `/customers/${customer.id}/points/${point.id}/location`, {
        version: point.version,
        value: readLocation(location, fromPhone.current),
      });
      router.replace(back);
    },
  });
  return (
    <FormScreen title={point.location ? 'Đổi tọa độ' : 'Thêm tọa độ'} subtitle={point.isDefault ? customer.name : point.address} back={back} submitLabel="Lưu tọa độ" form={form}>
      <CoordinatesField {...text('location')} acceptLink onLocated={(located) => (fromPhone.current = located)} />
    </FormScreen>
  );
}
