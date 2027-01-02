import { z } from 'zod';
import { coordinatesSchema } from './coordinates.ts';
import { weekdaysSchema } from './delivery-calendar.ts';
import { normalizeName } from './normalize-name.ts';
import { versionedSchema } from './version.ts';

const text = (label: string, max: number) =>
  z.string().trim().min(1, `Nhập ${label}.`).max(max, `Phần ${label} dài tối đa ${max} ký tự.`);
const code = text('mã', 20).toUpperCase();
/** Unknown stays null; the app never fills in a guess. */
const positive = (label: string, max: number) =>
  z.number(`Phần ${label} phải là số.`).positive(`Phần ${label} phải lớn hơn 0.`).max(max, `Phần ${label} quá lớn.`).nullable();
/** Money and kilograms. */
const whole = (label: string, max: number) =>
  z.int(`Phần ${label} phải là số nguyên.`).positive(`Phần ${label} phải lớn hơn 0.`).max(max, `Phần ${label} quá lớn.`).nullable();

export const warehouseInputSchema = z.object({
  code,
  name: text('tên kho', 100),
  address: text('địa chỉ', 300),
  location: coordinatesSchema.nullable(),
  /** Exactly one warehouse is in use; turning one on turns the other off. */
  active: z.boolean(),
});
export const warehouseSchema = warehouseInputSchema.extend({ id: z.uuid(), ...versionedSchema.shape });
export type Warehouse = z.infer<typeof warehouseSchema>;

export const ENERGY_TYPES = ['diesel', 'petrol', 'electric'] as const;
export type EnergyType = (typeof ENERGY_TYPES)[number];
export const ENERGY: Record<EnergyType, { label: string; unit: string }> = {
  diesel: { label: 'Dầu', unit: 'lít' },
  petrol: { label: 'Xăng', unit: 'lít' },
  electric: { label: 'Điện', unit: 'kWh' },
};

export const vehicleInputSchema = z.object({
  plate: text('biển số', 20).toUpperCase(),
  name: text('tên xe', 100),
  energyType: z.enum(ENERGY_TYPES),
  /** Litres or kWh per 100 km. */
  consumptionPer100Km: positive('mức tiêu hao', 1_000),
  /** VND per litre or kWh. */
  energyPriceVnd: whole('giá nhiên liệu', 1_000_000),
  payloadKg: whole('tải trọng', 100_000),
  weightKg: whole('khối lượng xe', 100_000),
  lengthM: positive('chiều dài', 30),
  widthM: positive('chiều rộng', 10),
  heightM: positive('chiều cao', 10),
  active: z.boolean(),
});
export const vehicleSchema = vehicleInputSchema.extend({ id: z.uuid(), ...versionedSchema.shape });
export type Vehicle = z.infer<typeof vehicleSchema>;

export const regionInputSchema = z.object({
  name: text('tên khu vực', 60).refine((name) => normalizeName(name) !== '', 'Nhập tên khu vực.'),
  /** Other spellings, such as the ones in the KiotViet "Khu vực" column. */
  aliases: z.array(text('tên gọi khác', 100)).max(50, 'Tối đa 50 tên gọi khác.'),
  /** When the truck goes there every week. */
  weekdays: weekdaysSchema.default([]),
  active: z.boolean(),
});
export const regionSchema = regionInputSchema.extend({ id: z.uuid(), ...versionedSchema.shape });
export type Region = z.infer<typeof regionSchema>;
