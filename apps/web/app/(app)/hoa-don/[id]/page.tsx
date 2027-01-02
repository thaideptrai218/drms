'use client';

import { formatDate, formatPhone, historySchema, INVOICE_STATUS, type InvoiceDetail, invoiceDetailSchema, invoiceStatusResultSchema, vietnamDate } from '@drms/shared';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { CustomerPhoto } from '@/components/customers/customer-photo';
import { Field } from '@/components/form/field';
import { EventList } from '@/components/history/event-list';
import { Button, ButtonLink } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { LoadState } from '@/components/ui/load-state';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { apiCall, errorMessage } from '@/lib/api-client';
import { useSession } from '@/lib/session';
import { useResource } from '@/lib/use-resource';

export default function InvoicePage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, retry, refresh } = useResource(`/invoices/${id}`, invoiceDetailSchema);
  if (!data) return <LoadState title="Hóa đơn" back="/hoa-don" error={error} retry={retry} />;
  return <Invoice invoice={data} refresh={refresh} />;
}

/** Every time somebody stood at the door with this paper. */
function History({ id }: { id: string }) {
  const { data } = useResource(`/invoices/${id}/history`, historySchema);
  if (!data?.length) return null;
  return (
    <section>
      <h2 style={{ marginBottom: 8 }}>Lịch sử giao</h2>
      <EventList events={data} />
    </section>
  );
}

function Invoice({ invoice, refresh }: { invoice: InvoiceDetail; refresh: () => void }) {
  const { me } = useSession();
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const { id, code, status, recipient, customerId } = invoice;
  const waiting = status === 'waiting';
  const isStaff = me.role !== 'driver';
  const canChange = waiting || (isStaff && (status === 'not_needed' || status === 'cancelled'));

  async function change(next: 'waiting' | 'not_needed' | 'cancelled') {
    if (next === 'cancelled' && !reason.trim()) return setProblem('Nhập lý do hủy.');
    setBusy(true);
    setProblem('');
    try {
      const { changed } = await apiCall('/invoices/status', invoiceStatusResultSchema, { method: 'POST', body: { ids: [id], status: next, reason } });
      if (!changed) setProblem('Tờ này vừa được người khác đổi. Xem lại trạng thái mới.');
      setCancelling(false);
      setReason('');
      refresh();
    } catch (error) {
      setProblem(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <ScreenHeader title={code} subtitle={`${INVOICE_STATUS[status]}, ngày ${formatDate(invoice.date, vietnamDate(new Date()))}`} back="/hoa-don" />
      <div className="scroll pad">
        <div className="stack">
          {invoice.reason && <Notice icon="warn">{invoice.reason}</Notice>}
          {invoice.trip && (isStaff || invoice.trip.holder === me.name) && (
            <div className="set">
              <Link href={`/chuyen/${invoice.trip.id}`}>
                <Icon name="road" />
                <span className="g">
                  <h3>{invoice.trip.name}</h3>
                  <span className="s mut ln">{invoice.trip.holder}</span>
                </span>
                <Icon name="next" />
              </Link>
            </div>
          )}
          {invoice.trip && !isStaff && invoice.trip.holder !== me.name && (
            <Notice icon="truck">
              Đang ở chuyến {invoice.trip.name} của {invoice.trip.holder}.
            </Notice>
          )}
          <div className="set">
            <Link href={`/khach/${customerId}`} style={{ padding: 10 }}>
              <CustomerPhoto customerId={customerId} photo={invoice.photo} />
              <span className="g">
                <h3>{invoice.name}</h3>
                <span className="s mut ln">{invoice.region}</span>
                {!invoice.hasLocation && <span className="s w ln">Chưa có tọa độ</span>}
              </span>
              <Icon name="next" />
            </Link>
          </div>
          {invoice.otherAddress && <Notice icon="warn">Giao tới địa chỉ khác, không phải cửa hàng của khách.</Notice>}
          <dl className="who">
            <div>
              <dt>Giao cho</dt>
              <dd>{recipient.name}</dd>
            </div>
            <div>
              <dt>Địa chỉ</dt>
              <dd>{recipient.address || 'Chưa có'}</dd>
            </div>
            <div>
              <dt>Điện thoại</dt>
              <dd>
                {recipient.phone ? (
                  <a className="lk" href={`tel:${recipient.phone}`}>
                    {formatPhone(recipient.phone)}
                  </a>
                ) : (
                  'Chưa có'
                )}
              </dd>
            </div>
            {invoice.note && (
              <div>
                <dt>Ghi chú</dt>
                <dd>{invoice.note}</dd>
              </div>
            )}
          </dl>
          <History id={id} />
          {cancelling && <Field label="Lý do hủy" value={reason} onValue={setReason} autoComplete="off" />}
        </div>
      </div>
      {(canChange || problem) && (
        <div className="dock">
          {problem && (
            <div role="alert">
              <Notice icon="warn">{problem}</Notice>
            </div>
          )}
          {canChange && !waiting && (
            <Button variant="outline" disabled={busy} onClick={() => change('waiting')}>
              Đưa về chờ giao
            </Button>
          )}
          {canChange && waiting && cancelling && (
            <div className="pair">
              <Button variant="outline" disabled={busy} onClick={() => setCancelling(false)}>
                Thôi
              </Button>
              <Button disabled={busy} onClick={() => change('cancelled')}>
                Hủy hóa đơn
              </Button>
            </div>
          )}
          {canChange && waiting && !cancelling && (
            <>
              <div className="pair">
                <ButtonLink variant="outline" href={`/hoa-don/${id}/sua`}>
                  <Icon name="pen" />
                  Sửa
                </ButtonLink>
                {isStaff && (
                  <Button variant="outline" disabled={busy} onClick={() => setCancelling(true)}>
                    Hủy hóa đơn
                  </Button>
                )}
              </div>
              {isStaff && (
                <Button variant="text" disabled={busy} onClick={() => change('not_needed')}>
                  Không cần giao
                </Button>
              )}
            </>
          )}
        </div>
      )}
    </>
  );
}
