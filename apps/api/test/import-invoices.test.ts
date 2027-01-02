import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { auditLogs, invoices } from '../src/db/schema/index.ts';
import { createImportKit, customer, invoice, LINK } from './import-kit.ts';

let t: Awaited<ReturnType<typeof createImportKit>>;
beforeAll(async () => {
  t = await createImportKit();
});
beforeEach(() => t.reset());
afterAll(() => t.close());

it('creates missing customers from invoices and never imports an invoice twice', async () => {
  const rows = [invoice('HD1'), invoice('HD1'), invoice('HD2'), invoice('HD3', { customerCode: 'KH2', name: 'Cửa hàng KH2' })];
  const first = await t.run('invoices', rows);
  expect([first.counts, first.newCustomers]).toEqual([{ new: 3 }, 2]);
  const second = await t.run('invoices', rows);
  expect([second.counts, second.newCustomers]).toEqual([{ unchanged: 3 }, 0]);
  expect(await t.db.$count(invoices)).toBe(3);
  expect((await t.invoiceOf('HD1'))!.customerId).toBe((await t.invoiceOf('HD2'))!.customerId);
});

it('leaves out walk-in customers, unreadable dates and lines without a code', async () => {
  const items = await t.preview('invoices', [invoice('HD1', { customerCode: '', name: 'Khách lẻ' }), invoice('HD2', { date: '' }), invoice('')]);
  expect(items.map((item) => item.outcome)).toEqual(['rejected', 'rejected', 'rejected']);
});

it('cancels a waiting invoice cancelled in KiotViet, but only warns when it is on the road', async () => {
  await t.run('invoices', [invoice('HD1'), invoice('HD2')]);
  await t.db.update(invoices).set({ status: 'in_trip' }).where(eq(invoices.code, 'HD2'));
  const gone = { status: 'Đã hủy' };
  const rows = [invoice('HD1', gone), invoice('HD2', gone), invoice('HD3', gone)];
  const items = await t.preview('invoices', rows);
  expect(items.map((item) => item.outcome)).toEqual(['cancelled', 'unchanged', 'already-cancelled']);
  expect(items[1]!.detail).toContain('trong chuyến');
  await t.run('invoices', rows);
  expect([(await t.invoiceOf('HD1'))!.status, (await t.invoiceOf('HD2'))!.status, await t.invoiceOf('HD3')]).toEqual(['cancelled', 'in_trip', undefined]);
});

it('updates a waiting invoice and leaves one on the road as it is', async () => {
  await t.run('invoices', [invoice('HD1'), invoice('HD2')]);
  await t.db.update(invoices).set({ status: 'delivered' }).where(eq(invoices.code, 'HD2'));
  const result = await t.run('invoices', [invoice('HD1', { note: 'Giao trước 10 giờ' }), invoice('HD2', { note: 'Giao trước 10 giờ' })]);
  expect(result.counts).toEqual({ updated: 1, unchanged: 1 });
  expect([(await t.invoiceOf('HD1'))!.note, (await t.invoiceOf('HD2'))!.note]).toEqual(['Giao trước 10 giờ', '']);
});

it('asks before a corrected invoice replaces the old one, also within one file', async () => {
  await t.run('invoices', [invoice('HD1')]);
  const rows = [invoice('HD1.01'), invoice('HD5'), invoice('HD5.01')];
  expect((await t.preview('invoices', rows)).map((item) => item.question?.yes)).toEqual(['Thay tờ cũ', undefined, 'Thay tờ cũ']);
  expect((await t.run('invoices', rows)).counts).toEqual({ new: 1, rejected: 2 });
  await t.run('invoices', rows, { 'HD1.01': true, 'HD5.01': false });
  expect(await t.invoiceOf('HD1')).toMatchObject({ status: 'cancelled', reason: 'Thay bằng HD1.01' });
  expect((await t.invoiceOf('HD5'))!.status).toBe('waiting');
});

it('still creates a new customer whose first invoice was held back by a question', async () => {
  await t.run('invoices', [invoice('HD1')]);
  const other = { customerCode: 'KH9', name: 'Cửa hàng KH9' };
  await t.run('invoices', [invoice('HD1.01', other), invoice('HD7', other)]);
  expect((await t.invoiceOf('HD7'))!.customerId).toBe((await t.customerOf('KH9'))!.id);
});

it('asks which customer is right when a hand-made invoice meets the file', async () => {
  const made = (await t.staff('POST', '/customers', { code: '', name: 'Khách tạo tay', phone: '', address: '', ward: '', area: '', note: '' })).json();
  await t.staff('POST', '/invoices', { customerId: made.id, code: '1', note: '' });
  const rows = [invoice('HD000001')];
  expect((await t.preview('invoices', rows))[0]!.question!.text).toContain('Khách tạo tay');
  await t.run('invoices', rows, { HD000001: true });
  expect((await t.invoiceOf('HD000001'))!.customerId).toBe((await t.customerOf('KH1'))!.id);
  expect(await t.db.$count(invoices)).toBe(1);
});

it('remembers that the customer chosen here was right', async () => {
  const made = (await t.staff('POST', '/customers', { code: '', name: 'Khách tạo tay', phone: '', address: '', ward: '', area: '', note: '' })).json();
  await t.staff('POST', '/invoices', { customerId: made.id, code: '1', note: '' });
  await t.run('invoices', [invoice('HD000001')], { HD000001: false });
  expect((await t.preview('invoices', [invoice('HD000001')]))[0]).toMatchObject({ outcome: 'unchanged', question: null });
  expect((await t.invoiceOf('HD000001'))!.customerId).toBe(made.id);
});

it('replaces the newest version when an invoice is corrected more than once', async () => {
  await t.run('invoices', [invoice('HD5')]);
  await t.run('invoices', [invoice('HD5.01')], { 'HD5.01': true });
  expect((await t.preview('invoices', [invoice('HD5.02')]))[0]!.question!.text).toContain('HD5.01');
  await t.run('invoices', [invoice('HD5.02')], { 'HD5.02': true });
  const statuses = async (...codes: string[]) => Promise.all(codes.map(async (code) => (await t.invoiceOf(code))!.status));
  expect(await statuses('HD5', 'HD5.01', 'HD5.02')).toEqual(['cancelled', 'cancelled', 'waiting']);
  await t.run('invoices', [invoice('HD6'), invoice('HD6.01'), invoice('HD6.02')], { 'HD6.01': true, 'HD6.02': true });
  expect(await statuses('HD6', 'HD6.01', 'HD6.02')).toEqual(['cancelled', 'cancelled', 'waiting']);
});

it('leaves nothing behind when a file with an invoice and its correction is undone', async () => {
  const wrong = await t.run('invoices', [invoice('HD5'), invoice('HD5.01')], { 'HD5.01': true });
  expect((await t.staff('POST', `/imports/${wrong.id}/undo`)).json()).toEqual({ removed: 2, kept: 0 });
  expect([await t.db.$count(invoices), await t.customerOf('KH1')]).toEqual([0, undefined]);
});

it('shows the ward in the address of an invoice', async () => {
  await t.run('invoices', [invoice('HD1', { address: 'Xóm 3', ward: 'Xã A' })]);
  const detail = (await t.staff('GET', `/invoices/${(await t.invoiceOf('HD1'))!.id}`)).json();
  expect(detail.recipient.address).toBe('Xóm 3, Xã A');
});

it('treats the same hamlet name in another ward as another address', async () => {
  const rows = [invoice('HD1', { address: 'Xóm 3', ward: 'Xã A', recipientAddress: 'Xóm 3', recipientWard: 'Xã B' })];
  expect((await t.preview('invoices', rows))[0]!.warnings).toContain('other-address');
  await t.run('invoices', rows);
  expect((await t.detailOf('KH1')).points[1].address).toBe('Xóm 3, Xã B');
});

it('keeps the delivery address when a later file leaves the recipient out', async () => {
  await t.run('invoices', [invoice('HD1', { recipientAddress: 'Số 99 chợ mới' })]);
  const before = (await t.invoiceOf('HD1'))!.pointId;
  expect((await t.run('invoices', [invoice('HD1')])).counts).toEqual({ unchanged: 1 });
  expect((await t.invoiceOf('HD1'))!.pointId).toBe(before);
});

it('keeps what was corrected here until KiotViet says something new', async () => {
  const rows = [invoice('HD1', { note: 'Giao sáng' })];
  await t.run('invoices', rows);
  const { id, customerId } = (await t.invoiceOf('HD1'))!;
  await t.staff('PUT', `/invoices/${id}`, { customerId, code: 'HD1', note: 'Giao chiều', version: 1 });
  expect((await t.run('invoices', rows)).counts).toEqual({ unchanged: 1 });
  expect((await t.invoiceOf('HD1'))!.note).toBe('Giao chiều');
  await t.run('invoices', [invoice('HD1', { note: 'Giao tối' })]);
  expect((await t.invoiceOf('HD1'))!.note).toBe('Giao tối');
});

it('brings a hidden customer back when there is something to deliver', async () => {
  await t.run('customers', [customer('KH1')]);
  const { id } = (await t.customerOf('KH1'))!;
  await t.staff('PUT', `/customers/${id}/active`, { version: 1, active: false });
  await t.run('invoices', [invoice('HD1')]);
  expect((await t.customerOf('KH1'))!.active).toBe(true);
});

it('never uses the shop location for an invoice sent to another address', async () => {
  t.links[`${LINK}a`] = { kind: 'found', location: { lat: 20.8, lng: 105.3 } };
  await t.run('customers', [customer('KH1', { note: `${LINK}a` })]);
  await t.staff('POST', '/customers/links/open');
  const elsewhere = { recipientName: 'Chị Mẫu', recipientPhone: '900000009', recipientAddress: 'Số 99 chợ mới' };
  const rows = [invoice('HD1'), invoice('HD2', elsewhere), invoice('HD3', elsewhere), invoice('HD4', { recipientName: 'Anh Mẫu' })];
  const items = await t.preview('invoices', rows);
  expect(items.map((item) => item.warnings)).toEqual([[], ['other-address', 'no-location'], ['other-address', 'no-location'], []]);
  await t.run('invoices', rows);
  const points = (await t.detailOf('KH1')).points;
  expect(points).toHaveLength(2);
  expect(points[1]).toMatchObject({ isDefault: false, name: 'Chị Mẫu', phone: '0900000009', address: 'Số 99 chợ mới', location: null });
  expect((await t.invoiceOf('HD4'))!.note).toBe('Người nhận: Anh Mẫu');
  expect((await t.run('invoices', rows)).counts).toEqual({ unchanged: 4 });
});

it('undoes an import but keeps what was used or changed since', async () => {
  await t.run('invoices', [invoice('HD1')]);
  const wrong = await t.run('invoices', [
    invoice('HD1.01'),
    invoice('HD2', { customerCode: 'KH2', name: 'Cửa hàng KH2' }),
    invoice('HD3', { customerCode: 'KH3', name: 'Cửa hàng KH3' }),
  ], { 'HD1.01': true });
  await t.db.update(invoices).set({ status: 'in_trip' }).where(eq(invoices.code, 'HD3'));
  expect((await t.staff('POST', `/imports/${wrong.id}/undo`)).json()).toEqual({ removed: 2, kept: 1 });
  expect((await t.invoiceOf('HD1'))!.status).toBe('waiting');
  expect([await t.invoiceOf('HD2'), await t.customerOf('KH2')]).toEqual([undefined, undefined]);
  expect((await t.customerOf('KH3'))!.name).toBe('Cửa hàng KH3');
  expect((await t.staff('POST', `/imports/${wrong.id}/undo`)).statusCode).toBe(409);
  const [latest] = (await t.staff('GET', '/imports?kind=invoices')).json();
  expect(latest).toMatchObject({ undone: true, by: 'kho', fileName: 'mau.xlsx' });
  expect((await t.run('invoices', [invoice('HD2')])).counts).toEqual({ new: 1 });
});

it('imports the largest allowed file', async () => {
  const rows = Array.from({ length: 5_000 }, (_, n) => invoice(`HD${n}`, { customerCode: `KH${n % 1_000}`, name: `Cửa hàng ${n % 1_000}` }));
  expect(await t.run('invoices', rows)).toMatchObject({ counts: { new: 5_000 }, newCustomers: 1_000 });
}, 30_000);

it('lets a driver import, but undo only their own import', async () => {
  const driver = await t.browser('taixe');
  const body = (code: string) => ({ fileName: 'a.xlsx', rows: [invoice(code)], answers: {} });
  const mine = (await driver('POST', '/imports/invoices', body('HD1'))).json();
  const theirs = await t.run('invoices', [invoice('HD2')]);
  expect((await driver('POST', `/imports/${theirs.id}/undo`)).statusCode).toBe(403);
  expect((await driver('POST', `/imports/${mine.id}/undo`)).json()).toEqual({ removed: 1, kept: 0 });
});

it('keeps personal data out of the audit log', async () => {
  await t.run('customers', [customer('KH1', { address: 'Ngõ 99 Bí Mật' })]);
  expect(JSON.stringify(await t.db.select().from(auditLogs))).not.toMatch(/Bí Mật|0900000001/);
});
