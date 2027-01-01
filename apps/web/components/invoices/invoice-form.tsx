'use client';

import { completeInvoiceCode, customerDetailSchema, type InvoiceDetail, invoiceInputSchema } from '@drms/shared';
import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { CustomerForm } from '@/components/customers/customer-form';
import { CustomerPhoto } from '@/components/customers/customer-photo';
import { Field, FieldError } from '@/components/form/field';
import { FormScreen } from '@/components/form/form-screen';
import { Icon } from '@/components/ui/icon';
import { apiGet, apiSend } from '@/lib/api-client';
import { useForm } from '@/lib/use-form';
import { CustomerPicker } from './customer-picker';

interface Picked {
  id: string;
  name: string;
  address: string;
  photo: string | null;
}

/** Adds an invoice by hand, or changes one that is still waiting. */
export function InvoiceForm({ invoice }: { invoice: InvoiceDetail | null }) {
  const router = useRouter();
  const back = invoice ? `/hoa-don/${invoice.id}` : '/hoa-don';
  const [step, setStep] = useState<'form' | 'pick' | 'new-customer'>('form');
  const [customer, setCustomer] = useState<Picked | null>(
    invoice && { id: invoice.customerId, name: invoice.name, address: invoice.otherAddress ?? invoice.recipient.address, photo: invoice.photo },
  );
  const { errors, text, form } = useForm({
    initial: { code: invoice?.code ?? '', note: invoice?.note ?? '' },
    schema: invoiceInputSchema,
    toInput: (values) => ({ ...values, customerId: customer?.id ?? '' }),
    submit: async (input) => {
      if (invoice) await apiSend('PUT', `/invoices/${invoice.id}`, { ...input, version: invoice.version });
      else await apiSend('POST', '/invoices', input);
      router.replace(back);
    },
  });

  function pick(next: Picked) {
    setCustomer(next);
    setStep('form');
  }
  if (step === 'pick') return <CustomerPicker onPick={pick} onNew={() => setStep('new-customer')} onBack={() => setStep('form')} />;
  if (step === 'new-customer') {
    return (
      <CustomerForm
        customer={null}
        back={back}
        onBack={() => setStep('pick')}
        onSaved={(id) => {
          apiGet(`/customers/${id}`, customerDetailSchema).then(pick, () => setStep('pick'));
        }}
      />
    );
  }
  return (
    <FormScreen title={invoice ? 'Sửa hóa đơn' : 'Tạo hóa đơn'} back={back} submitLabel="Lưu hóa đơn" form={form}>
      <div>
        <p className="s mut" style={{ marginBottom: 6 }}>Khách</p>
        {customer ? (
          <button type="button" className="pick" style={{ padding: 8, paddingRight: 14 }} onClick={() => setStep('pick')}>
            <CustomerPhoto customerId={customer.id} photo={customer.photo} />
            <span className="g">
              <b style={{ fontWeight: 600 }}>{customer.name}</b>
              <span className="s mut ln">{customer.address}</span>
            </span>
            <span style={{ color: 'var(--go)', fontWeight: 600 }}>Đổi</span>
          </button>
        ) : (
          <button type="button" className="shot" onClick={() => setStep('pick')}>
            <Icon name="shop" />
            <b>Chọn khách</b>
          </button>
        )}
        {errors.customerId && !customer && <FieldError>{errors.customerId}</FieldError>}
      </div>
      <CodeField {...text('code')} />
      <Field {...text('note')} label="Ghi chú cho người giao (không bắt buộc)" autoComplete="off" placeholder="Ví dụ: giao trước 10 giờ" />
    </FormScreen>
  );
}

interface CodeFieldProps {
  name: string;
  value: string;
  onValue: (value: string) => void;
  error?: string;
}

/** The last digits on the paper are enough; the rest of the code appears in front of them. */
function CodeField({ name, value, onValue, error }: CodeFieldProps) {
  const id = useId();
  const typed = value.trim();
  const full = completeInvoiceCode(typed);
  const prefix = typed && full.endsWith(typed) ? full.slice(0, -typed.length) : '';
  return (
    <div className="fld">
      <span>
        <label htmlFor={id}>Mã hóa đơn</label>
      </span>
      <div className="code num">
        {prefix && <span>{prefix}</span>}
        <input
          id={id}
          name={name}
          value={value}
          autoComplete="off"
          autoCapitalize="characters"
          aria-invalid={Boolean(error)}
          aria-describedby={`${id}-hint`}
          onChange={(event) => onValue(event.target.value)}
        />
      </div>
      {error ? <FieldError id={`${id}-hint`}>{error}</FieldError> : <small id={`${id}-hint`}>Gõ mấy số cuối là đủ, ví dụ 542.</small>}
    </div>
  );
}
