'use client';

import { customerDetailSchema } from '@drms/shared';
import { useParams, useRouter } from 'next/navigation';
import { CustomerForm } from '@/components/customers/customer-form';
import { LoadState } from '@/components/ui/load-state';
import { useResource } from '@/lib/use-resource';

export default function EditCustomerPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const back = `/khach/${id}`;
  const { data, error, retry } = useResource(`/customers/${id}`, customerDetailSchema);
  if (!data) return <LoadState title="Sửa khách" back={back} error={error} retry={retry} />;
  return <CustomerForm customer={data} back={back} onSaved={() => router.replace(back)} />;
}
