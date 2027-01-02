import type { CustomerRow, ImportItem, InvoiceRow } from '@drms/shared';
import { eq, sql } from 'drizzle-orm';
import { expect } from 'vitest';
import { customers, invoices } from '../src/db/schema/index.ts';
import type { OpenedLink } from '../src/links/open-maps-link.ts';
import type { RoutingProvider } from '../src/routing/routing-provider.ts';
import { createTestApp } from './test-app.ts';

export const LINK = 'https://maps.app.goo.gl/';
let line = 1;
export const customer = (code: string, change: Partial<CustomerRow> = {}): CustomerRow => ({
  row: (line += 1),
  code,
  name: `Cửa hàng ${code}`,
  phone: '0900000001',
  address: 'Số 1',
  region: '',
  ward: '',
  note: '',
  ...change,
});
export const invoice = (code: string, change: Partial<InvoiceRow> = {}): InvoiceRow => ({
  row: (line += 1),
  code,
  date: '2027-01-02',
  status: 'Hoàn thành',
  customerCode: 'KH1',
  name: 'Cửa hàng KH1',
  phone: '0900000001',
  address: 'Số 1',
  region: '',
  ward: '',
  recipientName: '',
  recipientPhone: '',
  recipientAddress: '',
  recipientRegion: '',
  recipientWard: '',
  note: '',
  ...change,
});

type Kind = 'customers' | 'invoices';

/** An app with a warehouse person signed in. Fill `links` to decide where Google Maps links lead. */
export async function createImportKit(routing?: RoutingProvider, origin?: string) {
  const links: Record<string, OpenedLink> = {};
  const app = await createTestApp({ openLink: async (link) => links[link] ?? { kind: 'unclear' }, routing, origin });
  const staff = await app.browser('kho');
  const customerOf = async (code: string) => (await app.db.select().from(customers).where(eq(customers.code, code)))[0];
  return {
    ...app,
    links,
    staff,
    customerOf,
    /** Empties the tables, which is far quicker than starting another database. */
    reset: async () => {
      for (const link of Object.keys(links)) delete links[link];
      await app.db.execute(sql`truncate delivery_events, trips, trip_invoices, trip_versions, routing_usage, warehouses, customers, delivery_points, customer_locations, customer_photos, invoices, imports, regions, calendar_days, routing_settings, audit_logs cascade`);
    },
    invoiceOf: async (code: string) => (await app.db.select().from(invoices).where(eq(invoices.code, code)))[0],
    detailOf: async (code: string) => (await staff('GET', `/customers/${(await customerOf(code))!.id}`)).json(),
    preview: async (kind: Kind, rows: unknown[]): Promise<ImportItem[]> =>
      (await staff('POST', `/imports/${kind}/preview`, { rows })).json().items,
    run: async (kind: Kind, rows: unknown[], answers: Record<string, boolean> = {}) => {
      const response = await staff('POST', `/imports/${kind}`, { fileName: 'mau.xlsx', rows, answers });
      expect(response.statusCode, response.body).toBe(201);
      return response.json() as { id: string; counts: Record<string, number>; newCustomers: number };
    },
  };
}
