'use client';

import {
  type CustomerDetail,
  customerDetailSchema,
  customerInputSchema,
  type LocationInput,
  parseCoordinates,
  parseMapsUrl,
  regionSchema,
  splitCoordinates,
} from '@drms/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { z } from 'zod';
import { CoordinatesField } from '@/components/form/coordinates-field';
import { Field, FieldError } from '@/components/form/field';
import { FormScreen } from '@/components/form/form-screen';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { apiCall, apiGet, apiSend, errorMessage } from '@/lib/api-client';
import { useForm } from '@/lib/use-form';
import { useResource } from '@/lib/use-resource';
import { PhotoButton } from './customer-photo';

const regionsSchema = regionSchema.array();
const createdSchema = z.object({ id: z.uuid() });
const formSchema = customerInputSchema.extend({ location: z.string() }).refine(({ location }) => !location.trim() || readLocation(location, ''), {
  path: ['location'],
  message: 'Chưa đọc được. Dán link Google Maps, hoặc hai số như 20.8245, 105.3391.',
});

/** Understands a pasted link or a pair of numbers; the other two are texts the phone filled in by itself. */
export function readLocation(text: string, fromPhone: string, scanned?: string): LocationInput['value'] | null {
  const typed = text.trim();
  const link = /https?:\/\/\S+/.exec(typed)?.[0];
  const location = parseCoordinates(typed) ?? (link ? null : splitCoordinates(typed).location);
  if (location) return { kind: 'coordinates', location, source: typed === scanned ? 'qr' : typed === fromPhone ? 'phone' : 'typed' };
  return link && parseMapsUrl(link).kind !== 'not-maps' ? { kind: 'link', link, scanned: typed === scanned } : null;
}

interface CustomerFormProps {
  /** Null adds a new customer. */
  customer: CustomerDetail | null;
  back: string;
  /** Replaces the link back when the form is part of another screen. */
  onBack?: () => void;
  onSaved: (id: string) => void;
  /** The link or coordinates read from the code on an invoice. */
  scanned?: string;
}

export function CustomerForm({ customer, back, onBack, onSaved, scanned }: CustomerFormProps) {
  const regions = useResource('/regions', regionsSchema);
  const fromPhone = useRef('');
  /** Chosen once, so that saving again after a lost answer does not add the customer twice. */
  const newId = useRef('');
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [photoProblem, setPhotoProblem] = useState('');
  /** The customer is saved, but its location or photo is not. */
  const [partly, setPartly] = useState<{ id: string; message: string }>();

  const { values, set, text, form } = useForm({
    initial: {
      name: customer?.name ?? '',
      phone: customer?.phone ?? '',
      address: customer?.address ?? '',
      regionId: customer?.regionId ?? null,
      note: customer?.note ?? '',
      code: customer?.code ?? '',
      location: scanned ?? '',
    },
    schema: formSchema,
    toInput: (input) => input,
    submit: async ({ location, ...input }) => {
      if (customer) {
        await apiSend('PUT', `/customers/${customer.id}`, { ...input, version: customer.version });
        return onSaved(customer.id);
      }
      newId.current ||= crypto.randomUUID();
      const { id } = await apiCall('/customers', createdSchema, { method: 'POST', body: { ...input, id: newId.current } });
      try {
        const value = readLocation(location, fromPhone.current, scanned);
        if (value) {
          const [point] = (await apiGet(`/customers/${id}`, customerDetailSchema)).points;
          await apiSend('PUT', `/customers/${id}/points/${point!.id}/location`, { version: point!.version, value });
        }
        if (photo) await apiSend('PUT', `/customers/${id}/photo`, photo);
      } catch (error) {
        // Saving again would add the customer twice, so the form ends here.
        return setPartly({ id, message: errorMessage(error) });
      }
      onSaved(id);
    },
  });

  if (partly) {
    return (
      <>
        <ScreenHeader title={values.name} />
        <div className="scroll pad" role="alert">
          <Notice icon="warn">Đã lưu khách, nhưng tọa độ hoặc ảnh thì chưa. {partly.message} Mở khách này để thêm lại.</Notice>
        </div>
        <div className="dock">
          <Button onClick={() => onSaved(partly.id)}>Tiếp tục</Button>
        </div>
      </>
    );
  }

  const choices = (regions.data ?? []).filter((region) => region.active || region.id === values.regionId);
  return (
    <FormScreen title={customer ? 'Sửa khách' : 'Thêm khách'} back={back} onBack={onBack} submitLabel="Lưu khách" form={form}>
      <Field {...text('name')} label="Tên khách" autoComplete="off" />
      <Field {...text('phone')} label="Điện thoại" type="tel" inputMode="tel" autoComplete="off" />
      <Field {...text('address')} label="Địa chỉ" autoComplete="off" />
      {choices.length > 0 && (
        <fieldset>
          <legend className="s mut" style={{ marginBottom: 6, padding: 0 }}>Khu vực</legend>
          <div className="chips">
            {choices.map(({ id, name }) => (
              <button key={id} type="button" className="chip" aria-pressed={values.regionId === id} onClick={() => set('regionId', values.regionId === id ? null : id)}>
                {name}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      {regions.error && <FieldError>Chưa tải được khu vực. {regions.error}</FieldError>}
      <Field {...text('note')} rows={2} label="Ghi chú cho người giao (không bắt buộc)" placeholder="Ví dụ: cổng sau, gọi trước khi đến" />
      {!customer && (
        <>
          <CoordinatesField {...text('location')} acceptLink onLocated={(located) => (fromPhone.current = located)} />
          <div>
            <PhotoButton className="shot" onPhoto={setPhoto} onProblem={setPhotoProblem}>
              {(busy) => (
                <>
                  {photo ? <PhotoPreview photo={photo} /> : <Icon name="cam" />}
                  <span>
                    <b className="ln">{busy ? 'Đang xử lý ảnh' : photo ? 'Đổi ảnh' : 'Chụp ảnh cửa hàng'}</b>
                    {!photo && <span className="s mut ln">Để sau cũng được</span>}
                  </span>
                </>
              )}
            </PhotoButton>
            {photoProblem && <FieldError>{photoProblem}</FieldError>}
          </div>
        </>
      )}
      <Field
        {...text('code')}
        label="Mã khách trong KiotViet (không bắt buộc)"
        autoComplete="off"
        autoCapitalize="characters"
        hint="Có mã thì lần nhập Excel sau nhận ra đúng khách này."
      />
    </FormScreen>
  );
}

function PhotoPreview({ photo }: { photo: Blob }) {
  const url = useMemo(() => URL.createObjectURL(photo), [photo]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return (
    <span className="ph">
      {/* eslint-disable-next-line @next/next/no-img-element -- a local picture that is not uploaded yet */}
      <img src={url} alt="Ảnh vừa chọn" />
    </span>
  );
}
