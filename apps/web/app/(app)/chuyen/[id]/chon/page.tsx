'use client';

import {
  addDays,
  addInvoicesResultSchema,
  FAIL_REASON,
  type CatalogInvoice,
  type CatalogPoint,
  formatDate,
  normalizeName,
  RECENT_DAYS,
  type TripDetail,
  tripDetailSchema,
  vietnamDate,
} from '@drms/shared';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { CustomerPhoto } from '@/components/customers/customer-photo';
import { Button } from '@/components/ui/button';
import { AppliedFilters, FilterButton } from '@/components/ui/filter';
import { Icon } from '@/components/ui/icon';
import { LoadState } from '@/components/ui/load-state';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { SearchBox } from '@/components/ui/search-box';
import { apiCall, errorMessage } from '@/lib/api-client';
import { useScanCatalog } from '@/lib/scan-catalog';
import { useToast } from '@/lib/toast';
import { useResource } from '@/lib/use-resource';

const ALL = '*';
const NO_REGION = 'Chưa có khu vực';

interface Row {
  invoice: CatalogInvoice;
  point: CatalogPoint;
  region: string;
}

export default function PickInvoicesPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, retry } = useResource(`/trips/${id}`, tripDetailSchema);
  const closed = data && !data.canAdd && 'Chuyến này không thêm hóa đơn được nữa.';
  if (!data || closed) return <LoadState title="Chọn hóa đơn" back={`/chuyen/${id}`} error={error ?? (closed || undefined)} retry={retry} />;
  return <PickInvoices trip={data} />;
}

function PickInvoices({ trip }: { trip: TripDetail }) {
  const router = useRouter();
  const toast = useToast();
  const { catalog, error, refresh } = useScanCatalog();
  const [search, setSearch] = useState('');
  const [region, setRegion] = useState(ALL);
  const [picked, setPicked] = useState<readonly string[]>([]);
  const [showOld, setShowOld] = useState(false);
  const [showOthers, setShowOthers] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);

  const today = vietnamDate(new Date());
  const points = new Map(catalog?.points.map((point) => [point.id, point]));
  const rows = (catalog?.invoices ?? []).flatMap((invoice): Row[] => {
    const point = points.get(invoice.pointId);
    return point ? [{ invoice, point, region: point.region || NO_REGION }] : [];
  });
  const typed = normalizeName(search);
  const digits = search.replace(/[\s.]/g, '');
  const found = ({ invoice, point }: Row) =>
    !typed || normalizeName(`${invoice.code} ${point.name} ${point.address}`).includes(typed) || (/^\d+$/.test(digits) && point.phone.includes(digits));

  const waiting = rows.filter((row) => row.invoice.status === 'waiting' && found(row));
  // Papers from long ago are mostly goods nobody delivers any more, so they never join "choose all".
  const isOld = ({ invoice }: Row) => !typed && !showOld && !invoice.deliverOn && invoice.date < addDays(today, -RECENT_DAYS);
  /** Promised for the day of this trip, or before. */
  const isDue = ({ invoice }: Row) => invoice.deliverOn !== null && invoice.deliverOn <= trip.date;
  const recent = waiting.filter((row) => !isOld(row));
  const old = waiting.length - recent.length;
  const others = rows.filter((row) => row.invoice.status === 'in_trip' && row.invoice.trip?.id !== trip.id && row.invoice.trip?.canTake && found(row));
  const regions = [...new Set(recent.map((row) => row.region))].sort((a, b) => Number(a === NO_REGION) - Number(b === NO_REGION) || a.localeCompare(b, 'vi'));
  const shown = region !== ALL && regions.includes(region) ? [region] : regions;
  const filter = {
    groups: {
      region: {
        label: 'Khu vực',
        options: [{ value: ALL, label: 'Tất cả' }, ...regions.map((name) => ({ value: name, label: name, count: recent.filter((row) => row.region === name).length }))],
      },
    },
    values: { region: regions.includes(region) ? region : ALL },
    defaults: { region: ALL },
    onApply: (next: { region: string }) => setRegion(next.region),
  };

  // Somebody may have taken a ticked one while this screen was open.
  const available = new Map([...waiting, ...others].map((row) => [row.invoice.id, row.invoice]));
  const chosen = picked.filter((id) => available.has(id) || rows.some((row) => row.invoice.id === id && !found(row)));
  const moving = chosen.filter((id) => rows.some((row) => row.invoice.id === id && row.invoice.trip)).length;
  const toggle = (ids: string[], on: boolean) => setPicked((current) => [...current.filter((id) => !ids.includes(id)), ...(on ? ids : [])]);

  async function save() {
    setBusy(true);
    setProblems([]);
    try {
      const items = chosen.map((id) => ({ id, from: rows.find((row) => row.invoice.id === id)?.invoice.trip?.id ?? null }));
      const { added, refused } = await apiCall(`/trips/${trip.id}/invoices`, addInvoicesResultSchema, { method: 'POST', body: { items } });
      if (!refused.length) {
        toast(`Đã thêm ${added.length} hóa đơn`);
        // The driving screen lives outside the signed-in pages, so it is loaded as a page of its own.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        if (trip.status === 'running') return window.location.assign('/tai-xe');
        return router.replace(`/chuyen/${trip.id}`);
      }
      setProblems([...(added.length ? [`Đã thêm ${added.length} tờ. Còn lại:`] : []), ...refused.map(({ code, message }) => `${code}: ${message}`)]);
      setPicked([]);
      refresh();
    } catch (failure) {
      setProblems([errorMessage(failure)]);
    }
    setBusy(false);
  }

  const line = ({ invoice, point }: Row) => {
    const on = picked.includes(invoice.id);
    return (
      <button key={invoice.id} type="button" role="checkbox" aria-checked={on} className="tr" onClick={() => toggle([invoice.id], !on)}>
        <CustomerPhoto customerId={point.customerId} photo={point.photo} />
        <span className="g">
          <h3>{point.name}</h3>
          <span className="s mut num ln">
            {invoice.code}
            {invoice.date !== today && `, ${formatDate(invoice.date, today)}`}
          </span>
          <span className="s mut ln">{invoice.trip ? `${invoice.trip.name}, ${invoice.trip.holder}` : point.address}</span>
          {invoice.deliverOn && <b className={`s num ln${isDue({ invoice, point, region: '' }) ? ' w' : ''}`}>Hẹn giao {formatDate(invoice.deliverOn, today)}</b>}
          {invoice.failed && (
            <span className="s w ln">
              Chưa giao được {invoice.failed.times} lần, lần cuối: {FAIL_REASON[invoice.failed.reason].toLowerCase()}
            </span>
          )}
          {invoice.postponed > 0 && <span className="s w ln">Đã hoãn {invoice.postponed} lần</span>}
          {!point.location && <span className="s w ln">Chưa có tọa độ</span>}
        </span>
        <span className="cb">
          <Icon name="ok" />
        </span>
      </button>
    );
  };

  return (
    <>
      <ScreenHeader
        title="Chọn hóa đơn"
        subtitle={trip.name}
        back={trip.status === 'running' ? '/tai-xe' : `/chuyen/${trip.id}`}
        action={
          <Link className="lk" href={`/chuyen/${trip.id}/quet`}>
            <Icon name="scan" />
            Quét
          </Link>
        }
      />
      <div className="pad" style={{ display: 'grid', gap: 10, paddingBottom: 10 }}>
        <div className="row" style={{ gap: 10 }}>
          <SearchBox label="Tìm hóa đơn" placeholder="Mã, tên, số điện thoại" initial="" onSearch={setSearch} />
          {regions.length > 1 && <FilterButton {...filter} />}
        </div>
        <AppliedFilters {...filter} />
      </div>
      <div className="scroll list" aria-busy={!catalog && !error}>
        {error && (
          <div className="pad" style={{ paddingTop: 12, paddingBottom: 12 }}>
            <Notice icon="warn">
              {catalog ? 'Danh sách này có thể đã cũ. ' : ''}
              {error}{' '}
              <button type="button" className="lk" onClick={refresh}>
                Thử lại
              </button>
            </Notice>
          </div>
        )}
        {shown.map((name) => {
          const group = recent.filter((row) => row.region === name).sort((a, b) => Number(isDue(b)) - Number(isDue(a)));
          const ids = group.map(({ invoice }) => invoice.id);
          const full = ids.every((id) => picked.includes(id));
          return (
            <section key={name} aria-label={name}>
              <div className="glist">
                <h3>{name}</h3>
                <button type="button" className="lk" onClick={() => toggle(ids, !full)}>
                  {full ? 'Bỏ chọn' : `Chọn cả ${group.length}`}
                </button>
              </div>
              {group.map(line)}
            </section>
          );
        })}
        {catalog && !recent.length && (
          <p className="pad mut" style={{ paddingTop: 20, paddingBottom: 12 }}>
            {typed ? 'Không có hóa đơn chờ giao nào khớp.' : 'Không còn hóa đơn chờ giao. Nhập thêm trong tab Hóa đơn.'}
          </p>
        )}
        {old > 0 && (
          <Button variant="text" onClick={() => setShowOld(true)}>
            Còn {old} tờ cũ hơn {RECENT_DAYS} ngày
          </Button>
        )}
        {others.length > 0 && (
          <>
            <button type="button" className="glist" aria-expanded={showOthers} onClick={() => setShowOthers(!showOthers)}>
              <h3>{others.length} hóa đơn đang ở chuyến khác</h3>
              <span className="lk">{showOthers ? 'Ẩn' : 'Xem'}</span>
            </button>
            {showOthers && others.map(line)}
          </>
        )}
      </div>
      {(chosen.length > 0 || problems.length > 0) && (
        <div className="dock">
          {problems.length > 0 && (
            <div role="alert">
              <Notice icon="warn">
                {problems.map((text) => (
                  <span key={text} className="ln">
                    {text}
                  </span>
                ))}
              </Notice>
            </div>
          )}
          {chosen.length > 0 && (
            <Button disabled={busy} onClick={save}>
              {busy ? 'Đang thêm' : `Thêm ${chosen.length} hóa đơn vào chuyến`}
            </Button>
          )}
          {moving > 0 && <p className="s mut" style={{ textAlign: 'center' }}>{moving} hóa đơn sẽ rời chuyến cũ</p>}
        </div>
      )}
    </>
  );
}
