'use client';

import { type DriverStop, FAIL_REASON, formatPhone, navigationUrl } from '@drms/shared';
import { ResultLine } from '@/components/history/result-line';
import { CoordinatesLine } from '@/components/map/coordinates-line';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { KmStone } from '@/components/ui/km-stone';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { formatPlace } from '@/lib/format-place';
import { openInvoices } from '@/lib/offline/driver-view';
import { LinkBar } from './link-bar';
import { ShopPhoto } from './shop-photo';
import type { Driving } from './use-driver';
import { show, showInstead } from './use-part';

const narrow = { flex: 'none', width: 64, padding: 0 } as const;

/** Everything about one stop. Looking changes nothing: a stop is next only once the driver goes there. */
export function StopScreen({ driving, stop }: { driving: Driving; stop: DriverStop }) {
  const { view, driver } = driving;
  const { current, remaining, results, numberOf } = view;
  const left = remaining.includes(stop);
  const arrived = view.arrived && stop === current;
  const open = openInvoices(stop, results);
  const tried = open.map(({ id }) => results[id]).find((result) => result?.outcome === 'retry_end');
  const arrive = () => void driving.look({ pointId: stop.pointId, arrived: true });
  const call = (label?: string) =>
    stop.phone ? (
      <a className="b alt" href={`tel:${stop.phone}`} aria-label={label ? undefined : 'Gọi khách'} style={label ? undefined : narrow}>
        <Icon name="phone" />
        {label}
      </a>
    ) : (
      label && (
        <Button variant="outline" disabled>
          Chưa có số
        </Button>
      )
    );

  return (
    <>
      <LinkBar driving={driving} />
      <ScreenHeader title="Chi tiết điểm giao" onBack={() => showInstead('')} />
      <div className="scroll">
        <section className="hero">
          {stop.photo ? (
            <button type="button" className="pic" aria-label="Xem ảnh lớn" onClick={() => show('anh', stop.pointId)}>
              <ShopPhoto key={stop.photo} userId={driver.id} customerId={stop.customerId} photo={stop.photo} />
              <span className="hint">
                <Icon name="find" />
                Xem ảnh lớn
              </span>
            </button>
          ) : (
            <div className="pic none">Chưa có ảnh cửa hàng</div>
          )}
          <div className="pad" style={{ paddingBottom: 18 }}>
            <div className="row" style={{ gap: 16, alignItems: 'flex-start' }}>
              <KmStone big tone={stop === current ? 'current' : left ? undefined : 'muted'}>
                <i>Điểm</i>
                {numberOf(stop)}
              </KmStone>
              <h1 className="g" style={{ fontSize: 27, paddingTop: 12 }}>
                {stop.name}
              </h1>
            </div>
            <p className="num" style={{ margin: '10px 0 12px', fontSize: 24, fontWeight: 700 }}>
              {(left ? open : stop.invoices).map(({ code }) => code).join(', ')}
            </p>
            <dl className="who">
              <div>
                <dt>Điện thoại</dt>
                <dd className="num">{stop.phone ? formatPhone(stop.phone) : 'Chưa có'}</dd>
              </div>
              <div>
                <dt>Địa chỉ</dt>
                <dd>{formatPlace(stop.address, stop.region) || 'Chưa có'}</dd>
              </div>
              <div>
                <dt>Tọa độ</dt>
                <dd>
                  <CoordinatesLine location={stop.location} />
                </dd>
              </div>
            </dl>
            <div style={{ display: 'grid', gap: 10, marginTop: 14 }}>
              {!left && stop.invoices.map(({ id }) => results[id] && <ResultLine key={id} result={results[id]} />)}
              {tried && <Notice icon="undo">Lần trước chưa giao được: {FAIL_REASON[tried.reason!].toLowerCase()}.</Notice>}
              {stop.note && <Notice icon="warn">{stop.note}</Notice>}
              {stop.invoices.map(({ id, code, note }) => note && <Notice key={id} icon="file">{stop.invoices.length > 1 ? `${code}: ${note}` : note}</Notice>)}
            </div>
          </div>
        </section>
      </div>
      <div className="dock">
        {arrived ? (
          <>
            <Button variant="delivered" onClick={() => show('xac-nhan')}>
              <Icon name="ok" />
              Đã giao
            </Button>
            <div className="row">
              <Button variant="outline" className="g" style={{ padding: '0 8px' }} onClick={() => show('khong-giao')}>
                Không giao được
              </Button>
              {call()}
              <a className="b alt" style={narrow} href={navigationUrl(stop.location)} target="_blank" rel="noreferrer" aria-label="Mở lại chỉ đường">
                <Icon name="nav" />
              </a>
            </div>
          </>
        ) : (
          <>
            <a className="b go" href={navigationUrl(stop.location)} target="_blank" rel="noreferrer" onClick={left ? arrive : undefined}>
              <Icon name="nav" />
              Chỉ đường
            </a>
            <div className="row">
              {call('Gọi khách')}
              {left && (
                <Button variant="outline" onClick={arrive}>
                  Đã đến nơi
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}
