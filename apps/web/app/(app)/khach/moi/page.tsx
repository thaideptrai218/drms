'use client';

import { useRouter } from 'next/navigation';
import { CustomerForm } from '@/components/customers/customer-form';

export default function NewCustomerPage() {
  const router = useRouter();
  return <CustomerForm customer={null} back="/khach" onSaved={(id) => router.replace(`/khach/${id}`)} />;
}
