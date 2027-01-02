'use client';

import {
  addDays,
  calendarDaySchema,
  formatDate,
  newTripInputSchema,
  plannedOn,
  regionSchema,
  ROLE_LABEL,
  type TripDetail,
  tripName,
  userSchema,
  vehicleSchema,
  vietnamDate,
} from '@drms/shared';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Field, FieldError } from '@/components/form/field';
import { FormScreen } from '@/components/form/form-screen';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';
import { apiSend, errorMessage } from '@/lib/api-client';
import { useScanCatalog } from '@/lib/scan-catalog';
import { useSession } from '@/lib/session';
import { useToast } from '@/lib/toast';
import { useForm } from '@/lib/use-form';
import { useResource } from '@/lib/use-resource';

const regionsSchema = regionSchema.array();
const usersSchema = userSchema.array();
const calendarSchema = calendarDaySchema.array();
const vehiclesSchema = vehicleSchema.array();
const weekday = new Intl.DateTimeFormat('vi-VN', { weekday: 'long', timeZone: 'UTC' });

/** Makes a trip, or changes one that has not left. */
export function TripForm({ trip }: { trip: TripDetail | null }) {
  const router = useRouter();
  const { me } = useSession();
  const today = vietnamDate(new Date());
  const regions = useResource('/regions', regionsSchema);
  const calendar = useResource('/calendar', calendarSchema);
  const { catalog, error: catalogError } = useScanCatalog();
  const [id] = useState(() => trip?.id ?? crypto.randomUUID());
  const back = trip ? `/chuyen/${trip.id}` : '/chuyen';

  const { values, set, text, errors, form } = useForm({
    initial: {
      date: trip?.date ?? today,
      regionIds: trip?.regionIds ?? [],
      /** Null while the name follows the day and the regions. */
      name: trip?.name ?? null,
      assigneeId: trip?.assignee.id ?? me.id,
      vehicleId: trip?.vehicleId ?? null,
    },
    schema: newTripInputSchema,
    toInput: (input) => ({ ...input, id, name: input.name ?? automatic(input.date, input.regionIds) }),
    submit: async ({ id: _id, ...input }) => {
      if (trip) {
        await apiSend('PUT', `/trips/${trip.id}`, { ...input, version: trip.version });
        return router.replace(back);
      }
      await apiSend('POST', '/trips', { id, ...input });
      router.replace(`/chuyen/${id}/chon`);
    },
  });

  const all = regions.data ?? [];
  const automatic = (date: string, ids: readonly string[]) =>
    tripName(date, all.filter((region) => ids.includes(region.id)).map(({ name }) => name), today);
  const nameOf = new Map(catalog?.points.map((point) => [point.id, point.region]));
  const waiting = (region: string) => catalog?.invoices.filter(({ status, pointId }) => status === 'waiting' && nameOf.get(pointId) === region).length;
  // The name of an old trip follows too, as long as nobody typed another one.
  const change = (next: { date?: string; regionIds?: string[] }) => {
    if (values.name === automatic(values.date, values.regionIds)) set('name', null);
    if (next.date) set('date', next.date);
    if (next.regionIds) set('regionIds', next.regionIds);
  };

  const days = [
    { date: today, label: 'Hôm nay' },
    { date: addDays(today, 1), label: 'Ngày mai' },
    { date: addDays(today, 2), label: weekday.format(new Date(addDays(today, 2))) },
  ];
  const other = !days.some(({ date }) => date === values.date);
  const plan = plannedOn(values.date, all, calendar.data ?? []);
  // Regions without waiting papers only make the list long. Until the count is known nothing is offered.
  const counted = Boolean(catalog || catalogError);
  const chosen = (region: { id: string }) => values.regionIds.includes(region.id) || Boolean(trip?.regionIds.includes(region.id));
  const choices = counted ? all.filter((region) => chosen(region) || (region.active && waiting(region.name) !== 0)) : [];

  return (
    <FormScreen title={trip ? 'Sửa chuyến' : 'Tạo chuyến'} back={back} submitLabel={trip ? 'Lưu chuyến' : 'Tạo và chọn hóa đơn'} form={form}>
      <section style={{ display: 'grid', gap: 10 }}>
        <h2>Ngày giao</h2>
        <div className="chips days">
          {days.map(({ date, label }) => (
            <button key={date} type="button" className="chip day" aria-pressed={values.date === date} onClick={() => change({ date })}>
              <span>{label}</span>
              <span className="num">{formatDate(date, today)}</span>
            </button>
          ))}
          <label className={other ? 'chip day pickday on' : 'chip pickday'}>
            {other ? (
              <>
                <span>{weekday.format(new Date(values.date))}</span>
                <span className="num">{formatDate(values.date, today)}</span>
              </>
            ) : (
              <Icon name="cal" />
            )}
            <input type="date" aria-label="Chọn ngày khác" min={today} value={values.date} onChange={(event) => event.target.value && change({ date: event.target.value })} />
          </label>
        </div>
        {plan.closed && <Notice icon="warn">Ngày này kho nghỉ giao{plan.closed.note && `: ${plan.closed.note}`}. Vẫn tạo chuyến được nếu cần.</Notice>}
      </section>
      {(all.length > 0 || regions.error) && (
        <section style={{ display: 'grid', gap: 10 }}>
          <h2>Khu vực</h2>
          {regions.error && <FieldError>Chưa tải được khu vực. {regions.error}</FieldError>}
          {!choices.length && !regions.error && <p className="mut">{counted ? 'Chưa có khu vực nào có đơn chờ giao.' : 'Đang đếm đơn chờ giao.'}</p>}
          {choices.map(({ id: regionId, name }) => {
            const on = values.regionIds.includes(regionId);
            const count = waiting(name);
            return (
              <button
                key={regionId}
                type="button"
                role="checkbox"
                className="pick"
                aria-checked={on}
                onClick={() => change({ regionIds: on ? values.regionIds.filter((other) => other !== regionId) : [...values.regionIds, regionId] })}
              >
                <u>
                  <Icon name="ok" />
                </u>
                <span className="g">
                  <h3>{name}</h3>
                  {plan.regionIds.includes(regionId) && <span className="s mut ln">Có trong lịch giao ngày này</span>}
                </span>
                {count !== undefined && <span className="mut num">{count ? `${count} chờ giao` : 'không có'}</span>}
              </button>
            );
          })}
        </section>
      )}
      <Field
        {...text('name')}
        value={values.name ?? automatic(values.date, values.regionIds)}
        onValue={(name) => set('name', name)}
        error={errors.name}
        label="Tên chuyến, sửa được"
        autoComplete="off"
      />
      {me.role !== 'driver' && (
        <StaffFields
          assigneeId={values.assigneeId}
          onAssignee={(assigneeId) => set('assigneeId', assigneeId)}
          vehicleId={values.vehicleId}
          onVehicle={(vehicleId) => set('vehicleId', vehicleId)}
        />
      )}
      {trip && <CancelTrip trip={trip} />}
    </FormScreen>
  );
}

interface StaffFieldsProps {
  assigneeId: string;
  onAssignee: (id: string) => void;
  vehicleId: string | null;
  onVehicle: (id: string | null) => void;
}

/** Drivers always make trips for themselves, so only the others choose who and with what. */
function StaffFields({ assigneeId, onAssignee, vehicleId, onVehicle }: StaffFieldsProps) {
  const people = useResource('/users', usersSchema);
  const vehicles = useResource('/vehicles', vehiclesSchema);
  const problem = people.error ?? vehicles.error;
  const order = { driver: 0, warehouse: 1, admin: 2 };
  const who = (people.data ?? []).filter((user) => user.active || user.id === assigneeId).sort((a, b) => order[a.role] - order[b.role]);
  const cars = (vehicles.data ?? []).filter((vehicle) => vehicle.active || vehicle.id === vehicleId);
  return (
    <>
      {problem && <FieldError>Chưa tải được người giao và xe. {problem}</FieldError>}
      {who.length > 0 && (
        <section style={{ display: 'grid', gap: 10 }}>
          <h2>Người giao</h2>
          <div className="chips">
            {who.map(({ id, name, role }) => (
              <button key={id} type="button" className="chip" aria-pressed={id === assigneeId} onClick={() => onAssignee(id)}>
                {name}
                {role !== 'driver' && `, ${ROLE_LABEL[role].toLowerCase()}`}
              </button>
            ))}
          </div>
        </section>
      )}
      {cars.length > 0 && (
        <section style={{ display: 'grid', gap: 10 }}>
          <h2>Xe (không bắt buộc)</h2>
          <div className="chips">
            {cars.map(({ id, plate, name }) => (
              <button key={id} type="button" className="chip" aria-pressed={id === vehicleId} onClick={() => onVehicle(id === vehicleId ? null : id)}>
                {name} {plate}
              </button>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function CancelTrip({ trip }: { trip: TripDetail }) {
  const router = useRouter();
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  async function cancel() {
    setBusy(true);
    try {
      await apiSend('POST', `/trips/${trip.id}/cancel`, { version: trip.version });
      toast(trip.invoices ? `Đã hủy chuyến, ${trip.invoices} hóa đơn về Chờ giao` : 'Đã hủy chuyến');
      router.replace('/chuyen');
    } catch (error) {
      setProblem(errorMessage(error));
      setBusy(false);
    }
  }
  if (!asking) {
    return (
      <Button variant="text" onClick={() => setAsking(true)}>
        Hủy chuyến này
      </Button>
    );
  }
  return (
    <div className="tip" style={{ display: 'grid', gap: 10 }}>
      <span>Hủy chuyến này?{trip.invoices > 0 && ` ${trip.invoices} hóa đơn sẽ về Chờ giao.`} Không lấy lại được chuyến đã hủy.</span>
      {problem && <span role="alert">{problem}</span>}
      <span className="pair">
        <Button variant="outline" disabled={busy} onClick={() => setAsking(false)}>
          Giữ lại
        </Button>
        <Button variant="outline" disabled={busy} onClick={cancel}>
          Hủy chuyến
        </Button>
      </span>
    </div>
  );
}
