'use client';

import { type CatalogInvoice, type CatalogPoint, formatCoordinates, formatDate, formatPhone, INVOICE_STATUS, type ScanCatalog, sortInvoices, vietnamDate } from '@drms/shared';
import { useState } from 'react';
import { CustomerPhoto } from '@/components/customers/customer-photo';
import { Button, ButtonLink } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';

interface CustomerResultProps {
  catalog: ScanCatalog;
  point: CatalogPoint;
  tripId: string;
  onAdd: (invoices: CatalogInvoice[]) => void;
  onSkip: () => void;
}

const codes = (invoices: CatalogInvoice[]) => invoices.map(({ code }) => code).join(', ');

/** The customer whose code was scanned and what can be done with their invoices. */
export function CustomerResult({ catalog, point, tripId, onAdd, onSkip }: CustomerResultProps) {
  const today = vietnamDate(new Date());
  const { waiting, inThisTrip, elsewhere, closed } = sortInvoices(catalog, point, tripId);
  const free = elsewhere.filter(({ trip }) => trip?.canTake);
  // One paper is in the hand. Older ones may still be at the warehouse, so they start unticked.
  const [ticked, setTicked] = useState(() => (waiting.length ? waiting : free).filter(({ date }, _, [first]) => date === first!.date).map(({ id }) => id));
  const day = ({ date }: CatalogInvoice) => (date === today ? '' : formatDate(date, today));
  const already = inThisTrip.length > 0 && <Notice icon="ok">{codes(inThisTrip)} đã có trong chuyến.</Notice>;
  const held = elsewhere.length > 0 && (
    <Notice icon="warn">
      {elsewhere.map(({ id, code, trip }) => (
        <span key={id} className="ln">
          {code} đang ở chuyến {trip!.name}, {trip!.holder}.
        </span>
      ))}
    </Notice>
  );
  /** Said only when the goods do not go to the address on the screen. */
  const address = ({ pointId }: CatalogInvoice) => (pointId === point.id ? undefined : catalog.points.find(({ id }) => id === pointId)?.address);
  const choices = (invoices: CatalogInvoice[], detail: (invoice: CatalogInvoice) => string) => (
    <div className="picks">
      {invoices.map((invoice) => {
        const on = ticked.includes(invoice.id);
        return (
          <button
            key={invoice.id}
            type="button"
            role="checkbox"
            aria-checked={on}
            className="pick num"
            onClick={() => setTicked(on ? ticked.filter((id) => id !== invoice.id) : [...ticked, invoice.id])}
          >
            <u>
              <Icon name="ok" />
            </u>
            <span className="g">
              <b style={{ fontSize: 24 }}>{invoice.code}</b>
              {detail(invoice) && <span className="s mut ln">{detail(invoice)}</span>}
            </span>
            <span className="mut">{day(invoice)}</span>
          </button>
        );
      })}
    </div>
  );
  const skip = (label: string) => (
    <Button variant="text" style={{ minHeight: 48 }} onClick={onSkip}>
      {label}
    </Button>
  );

  if (waiting.length === 1) {
    return (
      <>
        <Face point={point} note="Có 1 hóa đơn chờ giao" />
        <dl className="who">
          <div>
            <dt>Địa chỉ</dt>
            <dd>{point.address || 'Chưa có'}</dd>
          </div>
          <div>
            <dt>Điện thoại</dt>
            <dd className="num">{point.phone ? formatPhone(point.phone) : 'Chưa có'}</dd>
          </div>
          <div>
            <dt>Tọa độ</dt>
            <dd className="num">{point.location ? formatCoordinates(point.location) : 'Chưa có'}</dd>
          </div>
        </dl>
        {already}
        {held}
        {address(waiting[0]!) && <p className="w s">Giao tới địa chỉ khác: {address(waiting[0]!)}</p>}
        <div className="codeln num">
          <span className="mut">Hóa đơn</span>
          <b>{waiting[0]!.code}</b>
          {day(waiting[0]!) && <span className="w">Ngày {day(waiting[0]!)}</span>}
        </div>
        <Button onClick={() => onAdd(waiting)}>Thêm vào chuyến, quét tiếp</Button>
        {skip('Bỏ qua, quét tờ khác')}
      </>
    );
  }
  if (waiting.length > 1) {
    const chosen = waiting.filter(({ id }) => ticked.includes(id));
    return (
      <>
        <Face point={point} note={`Có ${waiting.length} hóa đơn chờ giao`} />
        <p className="mut">So mã với tờ trên tay rồi chọn đúng tờ.</p>
        {already}
        {held}
        {choices(waiting, (invoice) => address(invoice) ?? '')}
        <Button disabled={!chosen.length} onClick={() => onAdd(chosen)}>
          {chosen.length ? `Thêm ${chosen.length} hóa đơn, quét tiếp` : 'Chọn tờ trên tay'}
        </Button>
        {skip('Bỏ qua, quét tờ khác')}
      </>
    );
  }
  if (free.length > 1) {
    const chosen = free.filter(({ id }) => ticked.includes(id));
    return (
      <>
        <Face point={point} note="Đã ở chuyến khác" warn />
        <p className="mut">So mã với tờ trên tay rồi chọn đúng tờ.</p>
        {already}
        {choices(free, ({ trip }) => `${trip!.name}, ${trip!.holder}`)}
        <Button variant="outline" disabled={!chosen.length} onClick={() => onAdd(chosen)}>
          {chosen.length ? `Chuyển ${chosen.length} tờ sang chuyến này` : 'Chọn tờ trên tay'}
        </Button>
        {skip('Để nguyên, quét tờ khác')}
      </>
    );
  }
  if (elsewhere.length) {
    const shown = free[0] ?? elsewhere[0]!;
    const { name, holder, status } = shown.trip!;
    return (
      <>
        <Face point={point} note="Đã ở chuyến khác" warn />
        {already}
        <div className="codeln num">
          <b>{codes(free.length ? free : elsewhere)}</b>
        </div>
        <p className="mut">
          {name}, {holder}
        </p>
        {free.length ? (
          <Button variant="outline" onClick={() => onAdd(free)}>
            Chuyển sang chuyến này
          </Button>
        ) : (
          <p>{status === 'running' ? `${holder} đang đi giao tờ này.` : `Cần chuyển thì nhờ ${holder} hoặc kho.`}</p>
        )}
        {skip('Để nguyên, quét tờ khác')}
      </>
    );
  }
  if (inThisTrip.length) {
    return (
      <>
        <Face point={point} note="Đã quét rồi" />
        {already}
        <Button onClick={onSkip}>Quét tờ khác</Button>
      </>
    );
  }
  const [last] = closed;
  return (
    <>
      <Face point={point} note="Khách có trong sổ" />
      <Notice icon="warn">
        Không có hóa đơn nào đang chờ giao cho khách này.
        {last && ` Tờ gần nhất ${last.code}, ngày ${formatDate(last.date, today)}: ${INVOICE_STATUS[last.status].toLowerCase()}.`}
      </Notice>
      <ButtonLink href={`/hoa-don/tao?khach=${point.customerId}&chuyen=${tripId}`}>Tạo hóa đơn bằng tay</ButtonLink>
      {skip('Bỏ qua, quét tờ khác')}
    </>
  );
}

function Face({ point, note, warn }: { point: CatalogPoint; note: string; warn?: boolean }) {
  return (
    <div>
      <p className="s" style={{ color: warn ? 'var(--warn-i)' : 'var(--done)', fontWeight: 600, marginBottom: 8 }}>
        {note}
      </p>
      <div className="face">
        <CustomerPhoto customerId={point.customerId} photo={point.photo} />
        <h1 className="g">{point.name}</h1>
      </div>
      {!point.isDefault && <p className="w s" style={{ marginTop: 8 }}>Giao tới địa chỉ khác: {point.address}</p>}
    </div>
  );
}
