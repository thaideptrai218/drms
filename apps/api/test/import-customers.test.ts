import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { customers } from '../src/db/schema/index.ts';
import { createImportKit, customer, LINK } from './import-kit.ts';

let t: Awaited<ReturnType<typeof createImportKit>>;
beforeAll(async () => {
  t = await createImportKit();
});
beforeEach(() => t.reset());
afterAll(() => t.close());

it('previews without writing, then imports only good lines of a mixed file and skips them the second time', async () => {
  const good = Array.from({ length: 26 }, (_, n) => customer(`KH${n}`, { phone: `09000000${String(n).padStart(2, '0')}` }));
  const rows = [...good, customer('KH1'), customer(''), customer('KH90', { name: '' }), customer('KH91', { phone: '900000091' })];
  const items = await t.preview('customers', rows);
  expect(items.filter((item) => item.outcome === 'rejected').map((item) => item.detail)).toEqual([
    `Trùng mã với dòng ${good[1]!.row}.`,
    'Không có mã khách hàng.',
    'Không có tên.',
  ]);
  expect(items.at(-1)).toMatchObject({ outcome: 'new', warnings: ['phone-fixed', 'region-unknown', 'no-link'] });
  expect(await t.db.$count(customers)).toBe(0);

  expect((await t.run('customers', rows)).counts).toEqual({ new: 27, rejected: 3 });
  expect((await t.customerOf('KH91'))!.phone).toBe('0900000091');
  expect((await t.run('customers', rows)).counts).toEqual({ unchanged: 27, rejected: 3 });
  expect(await t.db.$count(customers)).toBe(27);
});

it('updates a customer from a newer file without emptying what the file leaves blank', async () => {
  await t.run('customers', [customer('KH1', { note: 'Cổng sau' })]);
  const result = await t.run('customers', [customer('KH1', { address: 'Số 2', phone: '' })]);
  expect(result.counts).toEqual({ updated: 1 });
  expect(await t.customerOf('KH1')).toMatchObject({ address: 'Số 2', phone: '0900000001', note: 'Cổng sau', version: 2 });
  expect((await t.staff('GET', `/customers?search=${encodeURIComponent('so 2')}`)).json().total).toBe(1);
});

it('keeps area and ward of KiotViet, and makes the regions from them', async () => {
  const admin = await t.browser('admin');
  const names = async () => (await admin('GET', '/regions')).json().map(({ name }: { name: string }) => name);
  const rows = [
    customer('KH1', { region: 'Hòa Bình - Huyện Tân Lạc', ward: 'Thị trấn Mãn Đức' }),
    customer('KH2', { region: 'Hòa Bình - Thành phố Hòa Bình' }),
    // The new division has no districts, but the ward lies in one.
    customer('KH3', { region: 'Tỉnh Phú Thọ', ward: 'Xã Tân Lạc' }),
    customer('KH4'),
  ];
  const items = await t.preview('customers', rows);
  expect(items.map((item) => item.warnings.includes('region-unknown'))).toEqual([false, false, false, true]);
  expect(await names()).toEqual([]);
  await t.run('customers', rows);
  expect((await names()).sort()).toEqual(['TP Hòa Bình', 'Tân Lạc']);
  expect(await t.detailOf('KH3')).toMatchObject({ address: 'Số 1', ward: 'Xã Tân Lạc', area: 'Tỉnh Phú Thọ', region: 'Tân Lạc' });
  expect((await t.staff('GET', '/customers?search=man%20duc')).json().items).toMatchObject([{ address: 'Số 1, Thị trấn Mãn Đức', region: 'Tân Lạc' }]);

  // A new name holds, also for customers who come later.
  const region = (await admin('GET', '/regions')).json().find(({ name }: { name: string }) => name === 'Tân Lạc');
  await admin('PUT', `/regions/${region.id}`, { ...region, name: 'Mường Bi' });
  await t.run('customers', [customer('KH5', { region: 'Hòa Bình - Huyện Tân Lạc' }), customer('KH2', { region: 'Hòa Bình - Huyện Tân Lạc' })]);
  expect([(await t.detailOf('KH5')).region, (await t.detailOf('KH2')).region]).toEqual(['Mường Bi', 'Mường Bi']);
  expect(await names()).toHaveLength(2);
});

it('takes a province typed in short, and never loses a region that was chosen by hand before', async () => {
  const fields = { code: 'KH9', name: 'Mẫu', phone: '', address: '', note: '' };
  await t.staff('POST', '/customers', { ...fields, area: 'phu tho', ward: 'Kim Bôi' });
  expect(await t.detailOf('KH9')).toMatchObject({ area: 'Tỉnh Phú Thọ', region: 'Kim Bôi' });
  await t.db.update(customers).set({ regionText: '', ward: '' });
  const { id } = await t.detailOf('KH9');
  await t.staff('PUT', `/customers/${id}`, { ...fields, area: '', ward: '', version: 1 });
  expect((await t.detailOf('KH9')).region).toBe('Kim Bôi');
});

it('takes coordinates written in the note like a link, and notices when a newer file moves them', async () => {
  const place = (lat: number) => ({ kind: 'found' as const, location: { lat, lng: 105.3391 } });
  const at = (lat: number) => `https://www.google.com/maps?q=${lat},105.3391`;
  Object.assign(t.links, { [at(20.8245)]: place(20.8245), [at(20.9245)]: place(20.9245) });
  const open = async () => (await t.staff('POST', '/customers/links/open')).json();
  const [first] = await t.preview('customers', [customer('KH1', { note: 'Cổng sau 20.8245, 105.3391' })]);
  expect(first!.warnings).not.toContain('no-link');

  await t.run('customers', [customer('KH1', { note: 'Cổng sau 20.8245, 105.3391' })]);
  expect(await open()).toMatchObject({ located: 1, remaining: 0 });
  expect(await t.customerOf('KH1')).toMatchObject({ note: 'Cổng sau' });
  expect((await t.detailOf('KH1')).points[0]).toMatchObject({ location: { lat: 20.8245, lng: 105.3391 } });
  // The same place written as a link is no news for the location.
  expect((await t.run('customers', [customer('KH1', { note: `Cổng sau ${at(20.8245)}` })])).counts).toEqual({ unchanged: 1 });
  await t.run('customers', [customer('KH1', { note: '20.9245,105.3391' })]);
  expect(await open()).toMatchObject({ conflicts: 1, remaining: 0 });
});

it('copies pictures only where there is no photo, and lets go of them when the import is undone', async () => {
  const jpeg = (fill: number) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(100, fill)]);
  const put = async (code: string, body: Buffer, query = '') =>
    (await t.staff('PUT', `/customers/${(await t.customerOf(code))!.id}/photo${query}`, body, { 'content-type': 'image/jpeg' })).statusCode;
  const photoOf = async (code: string) => (await t.staff('GET', `/customers/${(await t.customerOf(code))!.id}/photo`)).rawPayload[3];
  const missing = async () =>
    (await t.staff('POST', '/customers/photos/missing', { codes: ['KH1', 'KH2', 'KH3', 'LA'] })).json().map(({ code }: { code: string }) => code).sort();
  const { id } = await t.run('customers', [customer('KH1'), customer('KH2'), customer('KH3')]);
  expect(await missing()).toEqual(['KH1', 'KH2', 'KH3']);

  expect(await put('KH1', jpeg(1))).toBe(204);
  for (const code of ['KH1', 'KH2', 'KH3']) expect(await put(code, jpeg(2), '?imported=true')).toBe(204);
  expect([await photoOf('KH1'), await photoOf('KH2')]).toEqual([1, 2]);
  // Somebody takes a better one over the copy.
  expect(await put('KH3', jpeg(3))).toBe(204);
  expect(await missing()).toEqual([]);

  expect((await t.staff('POST', `/imports/${id}/undo`)).json()).toEqual({ removed: 1, kept: 2 });
  expect(await t.customerOf('KH2')).toBeUndefined();
});

it('opens 150 links in small groups and carries on after the network was lost halfway', async () => {
  const found = (n: number) => ({ kind: 'found' as const, location: { lat: 20 + n / 1_000, lng: 105 } });
  await t.run('customers', Array.from({ length: 150 }, (_, n) => customer(`KH${n}`, { note: `Gọi trước ${LINK}${n}` })));
  expect((await t.customerOf('KH0'))!.note).toBe('Gọi trước');
  const step = () => t.staff('POST', '/customers/links/open');
  for (let n = 1; n < 150; n += 1) t.links[LINK + n] = found(n);
  const totals = { located: 0, failed: 0 };
  let remaining = 150;
  while (remaining > 0) {
    if (remaining === 80) {
      for (let n = 0; n < 150; n += 1) t.links[LINK + n] = { kind: 'unavailable' };
      expect((await step()).statusCode).toBe(503);
      for (let n = 1; n < 150; n += 1) t.links[LINK + n] = found(n);
      delete t.links[`${LINK}0`];
    }
    const result = (await step()).json();
    totals.located += result.located;
    totals.failed += result.failed;
    expect(result.remaining).toBe(remaining - 10);
    remaining = result.remaining;
  }
  expect(totals).toEqual({ located: 149, failed: 1 });
  expect((await t.staff('GET', '/customers?filter=check-link')).json()).toMatchObject({ total: 1, checkLinks: 1, waitingLinks: 0 });
});

it('keeps links waiting when Google does not answer at all', async () => {
  for (const n of [1, 2]) t.links[LINK + n] = { kind: 'unavailable' };
  await t.run('customers', [customer('KH1', { note: `${LINK}1` }), customer('KH2', { note: `${LINK}2` })]);
  expect((await t.staff('POST', '/customers/links/open')).statusCode).toBe(503);
  expect((await t.staff('GET', '/customers')).json().waitingLinks).toBe(2);
});

it('asks when a newer link points somewhere else, and remembers the answer', async () => {
  t.links[`${LINK}old`] = { kind: 'found', location: { lat: 20.8, lng: 105.3 } };
  t.links[`${LINK}near`] = { kind: 'found', location: { lat: 20.8002, lng: 105.3 } };
  t.links[`${LINK}far`] = { kind: 'found', location: { lat: 20.9, lng: 105.3 } };
  const load = async (link: string) => {
    await t.run('customers', [customer('KH1', { note: LINK + link })]);
    await t.staff('POST', '/customers/links/open');
    return (await t.detailOf('KH1')).points[0];
  };
  await load('old');
  expect(await load('near')).toMatchObject({ linkState: 'done', location: { lat: 20.8 } });
  const point = await load('far');
  expect(point).toMatchObject({ linkState: 'conflict', location: { lat: 20.8 }, linkLocation: { lat: 20.9 } });
  const path = `/customers/${(await t.customerOf('KH1'))!.id}/points/${point.id}/location`;
  expect((await t.staff('PUT', path, { version: point.version, value: { kind: 'keep-current' } })).statusCode).toBe(204);
  expect(await load('far')).toMatchObject({ linkState: 'done', location: { lat: 20.8 } });
});

it('keeps a phone number corrected here, and takes the next one from KiotViet', async () => {
  await t.run('customers', [customer('KH1')]);
  const { id, name, address, note } = (await t.customerOf('KH1'))!;
  await t.staff('PUT', `/customers/${id}`, { code: 'KH1', name, address, note, ward: '', area: '', phone: '0900000002', version: 1 });
  expect((await t.run('customers', [customer('KH1')])).counts).toEqual({ unchanged: 1 });
  expect((await t.customerOf('KH1'))!.phone).toBe('0900000002');
  await t.run('customers', [customer('KH1', { phone: '0900000003' })]);
  expect((await t.customerOf('KH1'))!.phone).toBe('0900000003');
});

it('still asks about a new place when Google did not answer the first time', async () => {
  t.links[`${LINK}a`] = { kind: 'found', location: { lat: 20.8, lng: 105.3 } };
  await t.run('customers', [customer('KH1', { note: `${LINK}a` })]);
  await t.staff('POST', '/customers/links/open');
  await t.run('customers', [customer('KH1', { note: `${LINK}b` })]);
  t.links[`${LINK}b`] = { kind: 'unavailable' };
  expect((await t.staff('POST', '/customers/links/open')).statusCode).toBe(503);
  t.links[`${LINK}b`] = { kind: 'found', location: { lat: 20.9, lng: 105.3 } };
  expect((await t.staff('POST', '/customers/links/open')).json()).toMatchObject({ conflicts: 1, remaining: 0 });
});

it('does not blame the links Google did not answer for when others worked', async () => {
  await t.run('customers', [customer('KH1', { note: `${LINK}a` }), customer('KH2', { note: `${LINK}b` })]);
  t.links[`${LINK}a`] = { kind: 'found', location: { lat: 20.8, lng: 105.3 } };
  t.links[`${LINK}b`] = { kind: 'unavailable' };
  expect((await t.staff('POST', '/customers/links/open')).json()).toEqual({ located: 1, failed: 0, conflicts: 0, remaining: 1 });
});

it('updates the largest allowed file in few statements', async () => {
  const rows = (note: string) => Array.from({ length: 5_000 }, (_, n) => customer(`KH${n}`, { note }));
  await t.run('customers', rows('cũ'));
  expect((await t.run('customers', rows(`mới ${LINK}x`))).counts).toEqual({ updated: 5_000 });
}, 30_000);
