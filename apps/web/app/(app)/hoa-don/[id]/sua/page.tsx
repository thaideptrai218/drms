'use client';

import { invoiceDetailSchema } from '@drms/shared';
import { useParams } from 'next/navigation';
import { InvoiceForm } from '@/components/invoices/invoice-form';
import { LoadState } from '@/components/ui/load-state';
import { useResource } from '@/lib/use-resource';

export default function EditInvoicePage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, retry } = useResource(`/invoices/${id}`, invoiceDetailSchema);
  return data ? <InvoiceForm invoice={data} /> : <LoadState title="Sửa hóa đơn" back={`/hoa-don/${id}`} error={error} retry={retry} />;
}
