'use client';

import { type DriverStop, FAIL_REASON, formatCoordinates, formatDate, formatPhone, navigationUrl, vietnamDate } from '@drms/shared';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { KmStone } from '@/components/ui/km-stone';
import { Notice } from '@/components/ui/notice';
import { clockIn } from '@/lib/format-route';
import { minutesHome, openInvoices } from '@/lib/offline/driver-view';
import { useToast } from '@/lib/toast';
import { LinkBar } from './link-bar';
import { NudgeCard } from './replan/nudge-card';
import { ShopPhoto } from './shop-photo';
import type { Driving } from './use-driver';
import { show } from './use-part';

const narrow = { flex: 'none', width: 64, padding: 0 } as const;

/** The stop being driven to, and after arriving, what happened there. */
export function StopScreen({ driving, stop }: { driving: Driving; stop: DriverStop }) {
  const { view, driver } = driving;
  const { trip, count, remaining, results, arrived, numberOf } = view;
  const toast = useToast();
  const open = openInvoices(stop, results);
  const today = vietnamDate(new Date());
  const next = remaining.filter((each) => each !== stop).slice(0, 2);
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
  const copy = () =>
    navigator.clipboard.writeText(formatCoordinates(stop.location)).then(
      () => toast('Đã chép tọa độ'),
      () => toast(formatCoordinates(stop.location)),
    );

  return (
    <>
      <LinkBar driving={driving} />
      <div className="scroll">
        <div className="pad" style={{ paddingTop: 'max(14px,env(safe-area-inset-top))' }}>
          <div className="row sp">
            <Link className="ib" prefetch={false} style={{ margin: '0 -6px 0 -14px' }} href="/chuyen" aria-label="Về danh sách chuyến">
              <Icon name="back" />
            </Link>
            <p className="num g">
              <b style={{ fontSize: 22 }}>{count.delivered}</b>
              <span className="mut"> / {count.total} đơn đã giao</span>
            </p>
            <button type="button" className="lk" onClick={() => show('ca-tuyen')}>
              Cả tuyến
              <Icon name="next" />
            </button>
          </div>
          <progress className="bar" style={{ margin: '4px 0 14px' }} max={count.total} value={count.total - count.open} aria-label="Số đơn đã xử lý" />
          <NudgeCard driving={driving} />
          {trip.date < today && (
            <div style={{ paddingBottom: 14 }}>
              <Notice icon="warn">
                Chuyến ngày {formatDate(trip.date, today)} chưa kết thúc.{' '}
                <button type="button" className="lk" onClick={() => show('ve-kho')}>
                  Kết thúc chuyến
                </button>
              </Notice>
            </div>
          )}
        </div>
        <section className="hero">
          <div className="pic">
            {stop.photo ? (
              <ShopPhoto key={stop.photo} userId={driver.id} customerId={stop.customerId} photo={stop.photo} />
            ) : (
              <span className="shot" style={{ height: '100%', borderRadius: 0, justifyContent: 'center', paddingBottom: 40 }}>
                <Icon name="cam" />
                <b>Chưa có ảnh cửa hàng</b>
              </span>
            )}
          </div>
          <div className="pad" style={{ paddingBottom: 18 }}>
            <div className="row" style={{ gap: 16, alignItems: 'flex-start' }}>
              <KmStone big tone="current">
                <i>Điểm</i>
                {numberOf(stop)}
              </KmStone>
              <h1 className="g" style={{ fontSize: 27, paddingTop: 12 }}>
                {stop.name}
              </h1>
            </div>
            <p className="num" style={{ margin: '10px 0 12px', fontSize: 24, fontWeight: 700 }}>
              {open.map(({ code }) => code).join(', ')}
            </p>
            <dl className="who">
              <div>
                <dt>Điện thoại</dt>
                <dd className="num">{stop.phone ? formatPhone(stop.phone) : 'Chưa có'}</dd>
              </div>
              <div>
                <dt>Địa chỉ</dt>
                <dd>
                  {[stop.address, stop.region].filter(Boolean).join(', ') || 'Chưa có'}
                  <button type="button" className="lk ln" onClick={copy}>
                    Chép tọa độ
                  </button>
                </dd>
              </div>
            </dl>
            <div style={{ display: 'grid', gap: 10, marginTop: 14 }}>
              {tried && <Notice icon="undo">Lần trước chưa giao được: {FAIL_REASON[tried.reason!].toLowerCase()}.</Notice>}
              {stop.note && <Notice icon="warn">{stop.note}</Notice>}
              {open.map(({ id, code, note }) => note && <Notice key={id} icon="file">{open.length > 1 ? `${code}: ${note}` : note}</Notice>)}
            </div>
          </div>
        </section>
        <div className="pad row sp" style={{ paddingTop: 10 }}>
          <button type="button" className="lk num" onClick={() => show('ve-truoc-gio')}>
            <Icon name="home" />
            Về kho khoảng {clockIn(minutesHome(view))}
          </button>
          {remaining.length > 1 && (
            <button type="button" className="lk" onClick={() => show('ghe-lai-sau')}>
              Ghé lại sau
            </button>
          )}
        </div>
        {next.length > 0 && (
          <div className="pad" style={{ paddingTop: 4, paddingBottom: 16 }}>
            <p className="mut s">Tiếp theo</p>
            {next.map((each) => (
              <div key={each.pointId} className="row" style={{ padding: '8px 0' }}>
                <KmStone>{numberOf(each)}</KmStone>
                <h3>{each.name}</h3>
              </div>
            ))}
          </div>
        )}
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
            <a className="b go" href={navigationUrl(stop.location)} target="_blank" rel="noreferrer" onClick={arrive}>
              <Icon name="nav" />
              Chỉ đường
            </a>
            <div className="row">
              {call('Gọi khách')}
              <Button variant="outline" onClick={arrive}>
                Đã đến nơi
              </Button>
            </div>
          </>
        )}
      </div>
    </>
  );
}
