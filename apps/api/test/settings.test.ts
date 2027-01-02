import { type CalendarDay, DEFAULT_CAP, FREE_REQUESTS } from '@drms/shared';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { auditLogs, routingUsage } from '../src/db/schema/index.ts';
import { quotaMonth, spendRequest } from '../src/routing/routing-quota.ts';
import { createImportKit } from './import-kit.ts';

type Kit = Awaited<ReturnType<typeof createImportKit>>;
let t: Kit;
let admin: Kit['staff'];
beforeAll(async () => {
  t = await createImportKit();
  admin = await t.browser('admin');
});
beforeEach(() => t.reset());
afterAll(() => t.close());

it('keeps the weekly rule of a region and the days that differ', async () => {
  const region = (await admin('POST', '/regions', { name: 'Tân Lạc', aliases: [], active: true, weekdays: [4, 2, 4] })).json();
  expect(region.weekdays).toEqual([2, 4]);
  const tet = { date: '2099-02-06', regionId: null, kind: 'off', note: 'Tết' };
  const added = await admin('POST', '/calendar', tet);
  expect(added.statusCode, added.body).toBe(201);
  // The whole warehouse twice on one day, although null never equals null.
  expect((await admin('POST', '/calendar', tet)).statusCode).toBe(409);
  expect((await admin('POST', '/calendar', { ...tet, regionId: region.id, kind: 'extra' })).statusCode).toBe(201);
  expect((await admin('POST', '/calendar', { ...tet, kind: 'extra' })).statusCode).toBe(400);
  await admin('POST', '/calendar', { ...tet, date: '2020-01-01' });
  const list = async (): Promise<CalendarDay[]> => (await t.staff('GET', '/calendar')).json();
  expect((await list()).map(({ kind, note }) => `${kind} ${note}`).sort()).toEqual(['extra Tết', 'off Tết']);
  expect((await admin('DELETE', `/calendar/${added.json().id}`)).statusCode).toBe(204);
  expect(await list()).toHaveLength(1);
});

it('stops asking Google at the cap an admin sets, which cannot go past what is free', async () => {
  const usage = async () => (await t.staff('GET', '/routing/usage')).json();
  expect(await usage()).toEqual({ ready: false, month: quotaMonth(new Date()), requests: 0, cap: DEFAULT_CAP });
  expect((await admin('PUT', '/routing/cap', { cap: FREE_REQUESTS + 1 })).statusCode).toBe(400);
  for (const cap of [100, 2]) expect((await admin('PUT', '/routing/cap', { cap })).statusCode).toBe(204);
  await spendRequest(t.db);
  await spendRequest(t.db);
  await expect(spendRequest(t.db)).rejects.toMatchObject({ code: 'PROVIDER_QUOTA' });
  expect(await usage()).toMatchObject({ requests: 2, cap: 2 });
  expect(await t.db.select().from(routingUsage)).toHaveLength(1);
  expect((await t.db.select().from(auditLogs).where(eq(auditLogs.action, 'set-routing-cap'))).map(({ detail }) => detail)).toContainEqual({ from: 100, to: 2 });
});
