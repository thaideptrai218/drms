'use client';

import { type CustomerDetail, customerDetailSchema, type DeliveryPoint, formatDate, formatPhone, INVOICE_STATUS, vietnamDate, wholeAddress } from '@drms/shared';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { PhotoButton, photoUrl } from '@/components/customers/customer-photo';
import { PointLocation } from '@/components/customers/point-location';
import { ButtonLink } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { LoadState } from '@/components/ui/load-state';
import { Notice } from '@/components/ui/notice';
import { apiSend, errorMessage } from '@/lib/api-client';
import { useSession } from '@/lib/session';
import { useResource } from '@/lib/use-resource';

export default function CustomerPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, retry, refresh } = useResource(`/customers/${id}`, customerDetailSchema);
  if (!data) return <LoadState title="Khách" back="/khach" error={error} retry={retry} />;
  return <Customer customer={data} refresh={refresh} />;
}

function Customer({ customer, refresh }: { customer: CustomerDetail; refresh: () => void }) {
  const { me } = useSession();
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const { id, name, phone, photo, version, active } = customer;
  const [own, ...others] = customer.points as [DeliveryPoint, ...DeliveryPoint[]];
  const today = vietnamDate(new Date());

  /** Sends one change, then shows the customer as the server now has it. */
  async function change(path: string, body?: unknown, method: 'PUT' | 'DELETE' = 'PUT') {
    setBusy(true);
    setProblem('');
    try {
      await apiSend(method, `/customers/${id}${path}`, body);
      refresh();
    } catch (error) {
      setProblem(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  const location = (point: DeliveryPoint) => (
    <PointLocation
      customerId={id}
      point={point}
      busy={busy}
      onChoose={(kind) => change(`/points/${point.id}/location`, { version: point.version, value: { kind } })}
    />
  );
  const savePhoto = (jpeg: Blob) => apiSend('PUT', `/customers/${id}/photo`, jpeg).then(refresh);

  return (
    <>
      <div className="scroll list">
        <div className="shop">
          {photo ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- private and already small */}
              <img src={photoUrl(id, photo)} alt={`Cửa hàng ${name}`} />
              <PhotoButton className="tbw fl photo-change" onPhoto={savePhoto} onProblem={setProblem}>
                {(saving) => (
                  <>
                    <Icon name="cam" />
                    {saving ? 'Đang lưu ảnh' : 'Đổi ảnh'}
                  </>
                )}
              </PhotoButton>
            </>
          ) : (
            <PhotoButton className="shot" onPhoto={savePhoto} onProblem={setProblem}>
              {(saving) => (
                <>
                  <Icon name="cam" />
                  <b>{saving ? 'Đang lưu ảnh' : 'Chụp ảnh cửa hàng'}</b>
                </>
              )}
            </PhotoButton>
          )}
          <Link className="ib fl" style={{ left: 12 }} href="/khach" aria-label="Quay lại">
            <Icon name="back" />
          </Link>
        </div>
        <div className="pad" style={{ display: 'grid', gap: 16, paddingTop: 20, paddingBottom: 24 }}>
          {problem && (
            <div role="alert">
              <Notice icon="warn">{problem}</Notice>
            </div>
          )}
          <h1>{name}</h1>
          {!active && <Notice icon="warn">Khách này đã ẩn khỏi sổ.</Notice>}
          <dl className="who">
            {customer.code && <Row label="Mã" value={customer.code} />}
            <Row label="Địa chỉ" value={wholeAddress(customer) || 'Chưa có'} />
            <Row label="Khu vực giao" value={customer.region || 'Chưa có'} />
            <Row label="Điện thoại" value={phone ? formatPhone(phone) : 'Chưa có'} />
            <Row label="Tọa độ" value={own.location ? `${own.location.lat}, ${own.location.lng}` : 'Chưa có'} />
          </dl>
          {customer.note && <Notice icon="warn">{customer.note}</Notice>}
          {location(own)}
          {customer.samePlace.length > 0 && (
            <Notice icon="warn">
              Cùng chỗ với{' '}
              {customer.samePlace.map((other, index) => (
                <span key={other.id}>
                  {index > 0 && ', '}
                  <Link href={`/khach/${other.id}`} style={{ textDecoration: 'underline' }}>{other.name}</Link>
                </span>
              ))}
              . Có phải một khách không?
            </Notice>
          )}
          {others.length > 0 && (
            <section style={{ display: 'grid', gap: 14 }}>
              <h2>Địa chỉ giao khác</h2>
              {others.map((point) => (
                <div key={point.id} style={{ display: 'grid', gap: 8 }}>
                  <div>
                    <b>{point.address}</b>
                    <span className="s mut ln">{[point.name, point.phone && formatPhone(point.phone)].filter(Boolean).join(', ')}</span>
                  </div>
                  {location(point)}
                </div>
              ))}
            </section>
          )}
          {customer.invoices.length > 0 && (
            <section>
              <h2 style={{ marginBottom: 6 }}>Hóa đơn</h2>
              {customer.invoices.map((invoice) => (
                <Link
                  key={invoice.id}
                  href={`/hoa-don/${invoice.id}`}
                  className="row sp"
                  style={{ minHeight: 48, borderTop: '1px solid var(--line)' }}
                >
                  <b className="num">{invoice.code}</b>
                  <span className="mut">
                    {INVOICE_STATUS[invoice.status]}, {formatDate(invoice.date, today)}
                  </span>
                </Link>
              ))}
            </section>
          )}
          {photo && (
            <button type="button" className="lk" style={{ justifySelf: 'start' }} disabled={busy} onClick={() => change('/photo', undefined, 'DELETE')}>
              Xóa ảnh cửa hàng
            </button>
          )}
          {me.role !== 'driver' && (
            <button type="button" className="lk" style={{ justifySelf: 'start' }} disabled={busy} onClick={() => change('/active', { version, active: !active })}>
              {active ? 'Ẩn khách này khỏi sổ' : 'Đưa khách này về sổ'}
            </button>
          )}
        </div>
      </div>
      <div className="dock" style={{ gridTemplateColumns: phone ? '1fr 1fr' : '1fr' }}>
        {phone && (
          <a className="b alt" href={`tel:${phone}`}>
            <Icon name="phone" />
            Gọi
          </a>
        )}
        <ButtonLink variant="outline" href={`/khach/${id}/sua`}>
          <Icon name="pen" />
          Sửa
        </ButtonLink>
      </div>
    </>
  );
}

const Row = ({ label, value }: { label: string; value: string }) => (
  <div>
    <dt>{label}</dt>
    <dd>{value}</dd>
  </div>
);
