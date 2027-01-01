'use client';

import { type CatalogInvoice, type CatalogPoint, formatCoordinates, type ScanCatalog, type TripDetail } from '@drms/shared';
import Link from 'next/link';
import { type ChangeEvent, type FormEvent, useState } from 'react';
import { CustomerForm } from '@/components/customers/customer-form';
import { CustomerPhoto } from '@/components/customers/customer-photo';
import { Field } from '@/components/form/field';
import { CustomerPicker } from '@/components/invoices/customer-picker';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { LoadState } from '@/components/ui/load-state';
import { Notice } from '@/components/ui/notice';
import { apiSend, errorMessage } from '@/lib/api-client';
import { usePendingAdds } from '@/lib/pending-adds';
import { readPicture } from '@/lib/qr-scanner';
import { changePoint, placeInvoices, useScanCatalog } from '@/lib/scan-catalog';
import { useToast } from '@/lib/toast';
import { CameraView } from './camera-view';
import { CustomerResult } from './customer-result';
import { UnknownPlace } from './unknown-place';
import { type KnownCode, useScan } from './use-scan';

export function ScanScreen({ trip }: { trip: TripDetail }) {
  const { catalog, error, refresh, change } = useScanCatalog();
  if (!catalog) return <LoadState title="Quét hóa đơn" back={`/chuyen/${trip.id}`} error={error || undefined} retry={refresh} />;
  return <Scanning trip={trip} catalog={catalog} refresh={refresh} change={change} />;
}

interface ScanningProps {
  trip: TripDetail;
  catalog: ScanCatalog;
  refresh: () => void;
  change: (next: (catalog: ScanCatalog) => ScanCatalog) => void;
}

function Scanning({ trip, catalog, refresh, change }: ScanningProps) {
  const toast = useToast();
  const { step, onFrame, readTexts, identify, scanNext, showCustomer } = useScan(catalog);
  const [part, setPart] = useState<'scan' | 'paste' | 'book' | 'new'>('scan');
  const [asked, setAsked] = useState<CatalogPoint | null>(null);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const here: CatalogInvoice['trip'] = { id: trip.id, name: trip.name, holder: trip.assignee.name, status: 'draft', canTake: true };
  const count = catalog.invoices.filter((invoice) => invoice.trip?.id === trip.id).length;

  const { waiting, add, takeBack } = usePendingAdds(trip.id, {
    onSent: ({ refused }) => {
      if (!refused.length) return;
      setProblems((old) => [...old, ...refused.map(({ code, message }) => `${code}: ${message}`)]);
      // Shows again where the refused ones really are.
      refresh();
    },
    onRefused: (message) => {
      setProblems([message]);
      refresh();
    },
  });

  function addAll(invoices: CatalogInvoice[]) {
    const ids = invoices.map(({ id }) => id);
    setProblems([]);
    change((current) => placeInvoices(current, ids, here));
    add(invoices.map(({ id, code, trip: from }) => ({ id, code, from: from?.id ?? null })));
    toast(`Đã thêm ${invoices.map(({ code }) => code).join(', ')}`, () => void undoAdd(invoices));
    scanNext();
  }
  async function undoAdd(invoices: CatalogInvoice[]) {
    const ids = invoices.map(({ id }) => id);
    try {
      if (!takeBack(ids)) {
        const from = invoices[0]!.trip;
        if (from) await apiSend('POST', `/trips/${from.id}/invoices`, { items: ids.map((id) => ({ id, from: trip.id })) });
        else await apiSend('POST', `/trips/${trip.id}/invoices/remove`, { ids });
      }
      for (const invoice of invoices) change((current) => placeInvoices(current, [invoice.id], invoice.trip));
    } catch (failure) {
      setProblems([errorMessage(failure)]);
    }
  }

  const locationPath = (point: CatalogPoint) => `/customers/${point.customerId}/points/${point.id}/location`;
  async function giveLocation(point: CatalogPoint) {
    if (step.kind !== 'unknown') return;
    const { code, location } = step;
    setBusy(true);
    setProblems([]);
    try {
      const value = code.kind === 'link' ? { kind: 'link', link: code.link, scanned: true } : { kind: 'coordinates', location, source: 'qr' };
      await apiSend('PUT', locationPath(point), { version: point.version, value });
      const version = point.version + 1;
      change((current) => changePoint(current, point.id, { location, link: code.kind === 'link' ? code.link : point.link, version }));
      toast(`Đã lưu vị trí của ${point.name}`, () => void undoLocation({ ...point, version }, point));
      setAsked(null);
      showCustomer(point);
    } catch (failure) {
      setProblems([errorMessage(failure)]);
      refresh();
    } finally {
      setBusy(false);
    }
  }
  async function undoLocation(now: CatalogPoint, before: CatalogPoint) {
    try {
      await apiSend('PUT', locationPath(now), { version: now.version, value: { kind: 'previous' } });
      change((current) => changePoint(current, now.id, { location: before.location, link: null, version: now.version + 1 }));
      scanNext();
    } catch (failure) {
      setProblems([errorMessage(failure)]);
    }
  }

  async function choosePicture(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    setBusy(true);
    setProblems([]);
    const texts = await readPicture(file).catch(() => []);
    input.value = '';
    setBusy(false);
    if (texts.length) readTexts(texts);
    else setProblems(['Không thấy mã QR trong ảnh. Chụp gần hơn, đủ sáng, thấy trọn mã bên phải.']);
  }

  const ownPoint = (customerId: string) => catalog.points.find((point) => point.customerId === customerId && point.isDefault);
  if (part === 'book') {
    return (
      <CustomerPicker
        onBack={() => setPart('scan')}
        onNew={() => setPart('new')}
        onPick={({ id, name }) => {
          const point = ownPoint(id);
          setPart('scan');
          if (!point) {
            // Added by somebody else a moment ago.
            setProblems([`Chưa tải xong thông tin của ${name}. Chờ vài giây rồi chọn lại.`]);
            refresh();
          } else if (point.location) setAsked(point);
          else void giveLocation(point);
        }}
      />
    );
  }
  if (part === 'new' && step.kind === 'unknown') {
    return (
      <CustomerForm
        customer={null}
        back={`/chuyen/${trip.id}/quet`}
        onBack={() => setPart('scan')}
        scanned={step.code.kind === 'link' ? step.code.link : formatCoordinates(step.location)}
        onSaved={() => {
          refresh();
          setPart('scan');
          toast('Đã lưu khách. Quét lại tờ này để thêm hóa đơn.');
          scanNext();
        }}
      />
    );
  }

  const point = step.kind === 'customer' ? catalog.points.find(({ id }) => id === step.pointId) : undefined;
  return (
    <>
      <CameraView onCodes={part === 'scan' ? onFrame : () => undefined}>
        <Link className="tb" href={`/chuyen/${trip.id}`}>
          <Icon name="x" />
          Xong
        </Link>
        <span className="tb num">Chuyến có {count}</span>
      </CameraView>
      <section className="sheet" aria-live="polite">
        {waiting.length > 0 && <Notice icon="wait">{waiting.length} tờ đang chờ mạng. Cứ quét tiếp, có mạng app tự gửi.</Notice>}
        {problems.length > 0 && (
          <Notice icon="warn">
            {problems.map((text) => (
              <span key={text} className="ln">
                {text}
              </span>
            ))}
          </Notice>
        )}
        {step.kind === 'scanning' && part === 'paste' && (
          <PasteLink
            onBack={() => setPart('scan')}
            onText={(text) => {
              const read = readTexts([text]);
              if (read) setPart('scan');
              return read;
            }}
          />
        )}
        {step.kind === 'scanning' && part === 'scan' && (
          <>
            <ScanHint hint={step.hint} />
            <div className="row sp">
              <label className="lk picker">
                <input className="hide" type="file" accept="image/*" disabled={busy} onChange={choosePicture} />
                <Icon name="img" />
                {busy ? 'Đang đọc ảnh' : 'Chọn ảnh'}
              </label>
              <button type="button" className="lk" onClick={() => setPart('paste')}>
                <Icon name="link" />
                Dán link
              </button>
              <Link className="lk" href={`/chuyen/${trip.id}/chon`}>
                <Icon name="list" />
                Theo mã
              </Link>
            </div>
          </>
        )}
        {step.kind === 'opening' && <h1>Đang mở vị trí</h1>}
        {step.kind === 'failed' && <Failed message={step.message} code={step.code} onRetry={identify} onSkip={scanNext} />}
        {step.kind === 'choose' && (
          <>
            <div>
              <h1>Có {step.matches.length} khách ở gần điểm này</h1>
              <p className="mut" style={{ marginTop: 6 }}>So tên với tờ hóa đơn rồi chọn.</p>
            </div>
            <div className="picks">
              {step.matches.map(({ point: near, awayM }) => (
                <button key={near.id} type="button" className="pick" style={{ padding: 8 }} onClick={() => showCustomer(near)}>
                  <CustomerPhoto customerId={near.customerId} photo={near.photo} />
                  <span className="g">
                    <h3>{near.name}</h3>
                    <span className="s mut num ln">
                      {[...catalog.invoices.filter(({ pointId, status }) => pointId === near.id && status === 'waiting').map(({ code }) => code), awayM !== undefined && `cách ${awayM} m`]
                        .filter(Boolean)
                        .join(', ')}
                    </span>
                  </span>
                </button>
              ))}
            </div>
            <Button variant="text" style={{ minHeight: 48 }} onClick={scanNext}>
              Bỏ qua, quét tờ khác
            </Button>
          </>
        )}
        {step.kind === 'unknown' && (
          <UnknownPlace
            catalog={catalog}
            location={step.location}
            tripId={trip.id}
            asked={asked}
            busy={busy}
            onChoose={giveLocation}
            onKeepOld={(kept) => {
              setAsked(null);
              showCustomer(kept);
            }}
            onOther={() => setPart('book')}
            onNew={() => setPart('new')}
            onSkip={() => {
              setAsked(null);
              scanNext();
            }}
          />
        )}
        {point && <CustomerResult key={point.id} catalog={catalog} point={point} tripId={trip.id} onAdd={addAll} onSkip={scanNext} />}
        {step.kind === 'customer' && !point && <Button onClick={scanNext}>Quét lại</Button>}
      </section>
    </>
  );
}

function ScanHint({ hint }: { hint?: 'payment' | 'other' }) {
  const title = { payment: 'Đây là mã chuyển khoản', other: 'Mã này không phải vị trí khách' };
  return (
    <div>
      <h1>{hint ? title[hint] : 'Đưa mã QR bên phải vào khung'}</h1>
      <p className="mut" style={{ marginTop: 6 }}>
        {hint ? 'Đưa khung sang mã bên phải, có dòng chữ "Quét mã để xem vị trí khách hàng".' : 'Mã có dòng chữ "Quét mã để xem vị trí khách hàng".'}
      </p>
    </div>
  );
}

function Failed({ message, code, onRetry, onSkip }: { message: string; code: KnownCode; onRetry: (code: KnownCode) => void; onSkip: () => void }) {
  return (
    <>
      <div>
        <h1>Chưa nhận ra khách</h1>
        <p style={{ marginTop: 6 }}>Mã này chưa có trong sổ. {message}</p>
      </div>
      <Button onClick={() => onRetry(code)}>Thử lại</Button>
      <Button variant="text" style={{ minHeight: 48 }} onClick={onSkip}>
        Bỏ qua, quét tờ khác
      </Button>
    </>
  );
}

function PasteLink({ onText, onBack }: { onText: (text: string) => boolean; onBack: () => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!onText(text)) setError('Chưa đọc được. Dán link Google Maps, hoặc hai số như 20.8245, 105.3391.');
  }
  return (
    <form onSubmit={submit} style={{ display: 'grid', gap: 12 }} noValidate>
      <Field
        label="Link Google Maps hoặc tọa độ"
        value={text}
        onValue={(next) => {
          setText(next);
          setError('');
        }}
        error={error}
        autoComplete="off"
      />
      <Button type="submit">Tìm khách</Button>
      <Button variant="text" style={{ minHeight: 48 }} onClick={onBack}>
        Quay lại quét
      </Button>
    </form>
  );
}
