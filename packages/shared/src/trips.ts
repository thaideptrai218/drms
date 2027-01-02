import { z } from 'zod';
import { coordinatesSchema } from './coordinates.ts';
import { invoiceResultSchema } from './delivery-events.ts';
import { tripDepotSchema, tripRouteSchema } from './route-plan.ts';
import { formatDate } from './vietnam-time.ts';
import { versionedSchema } from './version.ts';

export const tripStatusSchema = z.enum(['draft', 'ready', 'running', 'done', 'cancelled']);
export type TripStatus = z.infer<typeof tripStatusSchema>;
export const TRIP_STATUS: Record<TripStatus, string> = {
  draft: 'Chưa xếp đường',
  ready: 'Đã xếp đường, sẵn sàng đi',
  running: 'Đang giao',
  done: 'Đã xong',
  cancelled: 'Đã hủy',
};

/** The name given to a trip until someone types another one. */
export function tripName(date: string, regions: readonly string[], today: string) {
  const places = regions.length > 1 ? `${regions.slice(0, -1).join(', ')} và ${regions.at(-1)}` : regions[0];
  return [`Trả hàng ${formatDate(date, today)}`, places].filter(Boolean).join(' - ');
}

export const tripInputSchema = z.object({
  name: z.string().trim().min(1, 'Nhập tên chuyến.').max(150, 'Tên chuyến dài tối đa 150 ký tự.'),
  date: z.iso.date('Chọn ngày giao.'),
  regionIds: z.array(z.uuid()).max(50),
  /** Left out by drivers, whose trips are always their own. */
  assigneeId: z.uuid().optional(),
  vehicleId: z.uuid().nullable(),
});
export type TripInput = z.infer<typeof tripInputSchema>;

/** The phone chooses the id, so that sending the form twice makes one trip. */
export const newTripInputSchema = tripInputSchema.extend({ id: z.uuid() });
export type NewTripInput = z.infer<typeof newTripInputSchema>;

export const tripSummarySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  date: z.iso.date(),
  status: tripStatusSchema,
  assignee: z.object({ id: z.uuid(), name: z.string() }),
  invoices: z.int(),
  stops: z.int(),
  /** Invoices that need nothing more, while the trip is on the road; null before and after. */
  settled: z.int().nullable().default(null),
});
export type TripSummary = z.infer<typeof tripSummarySchema>;

export const tripListSchema = z.object({
  open: z.array(tripSummarySchema),
  /** The most recent ones, newest first. */
  closed: z.array(tripSummarySchema),
});

export const tripInvoiceSchema = z.object({
  id: z.uuid(),
  code: z.string(),
  date: z.iso.date(),
  note: z.string(),
  customerId: z.uuid(),
  pointId: z.uuid(),
  name: z.string(),
  phone: z.string(),
  address: z.string(),
  region: z.string(),
  photo: z.string().nullable(),
  location: coordinatesSchema.nullable(),
  /** Written about the customer, for whoever delivers. */
  customerNote: z.string(),
  /** What happened at the door in this trip. */
  result: invoiceResultSchema.nullable(),
  needsReview: z.boolean(),
});
export type TripInvoice = z.infer<typeof tripInvoiceSchema>;

export const tripDetailSchema = z.object({
  ...tripSummarySchema.shape,
  /** Invoices still in the trip, in the order of the route, or as they were added. */
  items: z.array(tripInvoiceSchema),
  regionIds: z.array(z.uuid()),
  vehicleId: z.uuid().nullable(),
  /** Energy for one kilometre; null while the vehicle lacks the figures. */
  vndPerKm: z.number().nullable(),
  /** Where trips start and end; null until somebody adds it. */
  depot: tripDepotSchema.nullable(),
  route: tripRouteSchema.nullable(),
  canEdit: z.boolean(),
  /** True while on the road too, for the person who drives. */
  canAdd: z.boolean(),
  /** Invoices someone else took out, until the holder has seen it. */
  takenOut: z.array(z.object({ code: z.string(), by: z.string(), to: z.string().nullable() })),
  ...versionedSchema.shape,
});
export type TripDetail = z.infer<typeof tripDetailSchema>;

export const addInvoicesInputSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.uuid(),
        /** The trip the person saw it in; null when it was waiting. Anything else means someone was faster. */
        from: z.uuid().nullable(),
      }),
    )
    .min(1)
    .max(300),
});
export const removeInvoicesInputSchema = z.object({ ids: z.array(z.uuid()).min(1).max(300) });

export const addInvoicesResultSchema = z.object({
  added: z.array(z.uuid()),
  /** `message` says why in words, such as who took it. */
  refused: z.array(z.object({ id: z.uuid(), code: z.string(), message: z.string() })),
});
export type AddInvoicesResult = z.infer<typeof addInvoicesResultSchema>;
