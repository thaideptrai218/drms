'use client';

import {
  formatDate,
  INVOICE_STATUS,
  type InvoiceListItem,
  invoiceListSchema,
  type InvoiceStatus,
  invoiceStatusResultSchema,
  invoiceStatusSchema,
  RECENT_DAYS,
  vietnamDate,
} from '@drms/shared';
import Link from 'next/link';
import { useState } from 'react';
import { CustomerPhoto } from '@/components/customers/customer-photo';
import { TabBar } from '@/components/tab-bar';
import { Button, ButtonLink } from '@/components/ui/button';
import { AppliedFilters, FilterButton } from '@/components/ui/filter';
import { Icon } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { SearchBox } from '@/components/ui/search-box';
import { apiCall, errorMessage } from '@/lib/api-client';
import { useSession } from '@/lib/session';
import { useListStart } from '@/lib/use-list-start';
import { usePages } from '@/lib/use-pages';
import { useRemembered } from '@/lib/use-remembered';

const DEFAULTS: { status: InvoiceStatus; days: 'recent' | 'all' } = { status: 'waiting', days: 'recent' };

export default function InvoicesPage() {
  const { me } = useSession();
  const isStaff = me.role !== 'driver';
  const [search, setSearch] = useRemembered('invoices.search', '');
  const [status, setStatus] = useRemembered('invoices.status', DEFAULTS.status);
  const [all, setAll] = useRemembered('invoices.all', false);
  /** Null unless the person is marking several invoices at once. */
  const [picked, setPicked] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();
  const query = new URLSearchParams({ search, status, all: String(all) });
  const { data, error, loading, hasMore, loadingMore, more, reload } = usePages(`/invoices?${query}`, invoiceListSchema);
  const list = useListStart(`${query} ${error ?? message?.text ?? ''}`);

  const target = status === 'waiting' ? 'not_needed' : 'waiting';
  const canPick = isStaff && (status === 'waiting' || status === 'not_needed') && Boolean(data?.items.length);
  const toggle = (id: string) => setPicked((current) => (current?.includes(id) ? current.filter((other) => other !== id) : [...(current ?? []), id]));

  const filter = {
    groups: {
      status: { label: 'Trạng thái', options: invoiceStatusSchema.options.map((value) => ({ value, label: INVOICE_STATUS[value], count: data?.counts[value] })) },
      days: {
        label: 'Ngày trên hóa đơn',
        options: [
          { value: 'recent' as const, label: `${RECENT_DAYS} ngày qua` },
          { value: 'all' as const, label: 'Mọi ngày' },
        ],
      },
    },
    values: { status, days: all ? ('all' as const) : ('recent' as const) },
    defaults: DEFAULTS,
    onApply: (next: typeof DEFAULTS) => {
      setStatus(next.status);
      setAll(next.days === 'all');
      setPicked(null);
      setMessage(undefined);
    },
  };
  async function mark(ids: string[]) {
    setBusy(true);
    try {
      const body = { ids, status: target, reason: '' };
      const { changed, skipped } = await apiCall('/invoices/status', invoiceStatusResultSchema, { method: 'POST', body });
      const where = INVOICE_STATUS[target].toLowerCase();
      setMessage({ ok: true, text: `Đã chuyển ${changed} tờ sang ${where}.${skipped ? ` ${skipped} tờ giữ nguyên vì vừa có người đổi.` : ''}` });
      setPicked(null);
      reload();
    } catch (failure) {
      setMessage({ ok: false, text: errorMessage(failure) });
    } finally {
      setBusy(false);
    }
  }

  const today = vietnamDate(new Date());
  return (
    <>
      <ScreenHeader
        title={picked ? `Đã chọn ${picked.length}` : 'Hóa đơn'}
        subtitle={data && `${data.counts[status]} tờ ${INVOICE_STATUS[status].toLowerCase()}`}
        action={
          (canPick || picked) && (
            <button type="button" className="lk" onClick={() => setPicked(picked ? null : [])}>
              {picked ? 'Thôi' : 'Chọn nhiều'}
            </button>
          )
        }
      />
      <div className="scroll" aria-busy={loading}>
        {!picked && (
          <div className="pad row">
            <ButtonLink variant="outline" href="/hoa-don/nhap" style={{ padding: '0 10px' }}>
              <Icon name="file" />
              Nhập Excel
            </ButtonLink>
            <ButtonLink variant="outline" href="/hoa-don/tao" style={{ padding: '0 10px' }}>
              <Icon name="plus" />
              Tạo tay
            </ButtonLink>
          </div>
        )}
        <div className="pad finder">
          <div className="row" style={{ gap: 10 }}>
            <SearchBox label="Tìm hóa đơn" placeholder="Mã, tên, số điện thoại" initial={search} onSearch={setSearch} />
            {!picked && <FilterButton {...filter} />}
          </div>
          {!picked && <AppliedFilters {...filter} />}
        </div>
        <div ref={list} className="list">
          <div aria-live="polite">
            {(error || message) && (
              <div className="pad" style={{ paddingTop: 12, paddingBottom: 12 }}>
                <Notice icon={!error && message?.ok ? 'ok' : 'warn'}>
                  {error ?? message?.text}{' '}
                  {error && (
                    <button type="button" className="lk" onClick={reload}>
                      Thử lại
                    </button>
                  )}
                </Notice>
              </div>
            )}
          </div>
          {data?.items.map((invoice) =>
            picked ? (
              <button key={invoice.id} type="button" role="checkbox" aria-checked={picked.includes(invoice.id)} className="tr" onClick={() => toggle(invoice.id)}>
                <InvoiceSummary invoice={invoice} today={today} />
                <span className="cb">
                  <Icon name="ok" />
                </span>
              </button>
            ) : (
              <Link key={invoice.id} className="tr" href={`/hoa-don/${invoice.id}`}>
                <InvoiceSummary invoice={invoice} today={today} />
                <Icon name="next" />
              </Link>
            ),
          )}
          {data && data.items.length === 0 && !error && (
            <p className="pad mut" style={{ paddingTop: 20 }}>
              {search
                ? `Không có hóa đơn ${INVOICE_STATUS[status].toLowerCase()} nào khớp.`
                : data.older
                  ? `Không có tờ nào trong ${RECENT_DAYS} ngày qua.`
                  : status === 'waiting'
                    ? 'Chưa có hóa đơn chờ giao. Nhập file từ KiotViet, hoặc tạo tay.'
                    : 'Không có hóa đơn nào trong mục này.'}
            </p>
          )}
          {hasMore && (
            <Button variant="text" onClick={more} disabled={loadingMore}>
              {loadingMore ? 'Đang tải' : 'Xem thêm'}
            </Button>
          )}
          {data && data.older > 0 && !hasMore && (
            <Button variant="text" onClick={() => setAll(true)}>
              Còn {data.older} tờ cũ hơn {RECENT_DAYS} ngày
            </Button>
          )}
        </div>
      </div>
      {picked ? (
        <div className="dock">
          <Button disabled={busy || !picked.length} onClick={() => mark(picked)}>
            {target === 'not_needed' ? 'Không cần giao' : 'Đưa về chờ giao'}
            {picked.length > 0 && ` ${picked.length} tờ`}
          </Button>
        </div>
      ) : (
        <TabBar />
      )}
    </>
  );
}

function InvoiceSummary({ invoice, today }: { invoice: InvoiceListItem; today: string }) {
  return (
    <>
      <CustomerPhoto customerId={invoice.customerId} photo={invoice.photo} />
      <span className="g">
        <b className="num ln">{invoice.code}</b>
        <span className="ln">{invoice.name}</span>
        <span className="s mut ln">
          {[invoice.trip ? `${invoice.trip.name}, ${invoice.trip.holder}` : (invoice.otherAddress ?? invoice.region), invoice.date !== today && formatDate(invoice.date, today)].filter(Boolean).join(', ')}
        </span>
        {!invoice.hasLocation && <span className="s w ln">Chưa có tọa độ</span>}
      </span>
    </>
  );
}
