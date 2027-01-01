import { InvoiceForm } from '@/components/invoices/invoice-form';

/** The scanner comes here with a customer and its trip already known. */
export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<{ khach?: string; chuyen?: string }> }) {
  const { khach, chuyen } = await searchParams;
  return <InvoiceForm invoice={null} customerId={khach} tripId={chuyen} />;
}
