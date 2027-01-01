import { asc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { auditLogs, organizations } from '../src/db/schema/index.ts';
import { createTestApp, PASSWORD } from './test-app.ts';

let t: Awaited<ReturnType<typeof createTestApp>>;
let admin: Awaited<ReturnType<typeof t.browser>>;
beforeAll(async () => {
  t = await createTestApp();
  admin = await t.browser('admin');
});
afterAll(() => t.close());

const actions = async (id: string) =>
  (await t.db.select().from(auditLogs).where(eq(auditLogs.entityId, id)).orderBy(asc(auditLogs.occurredAt))).map(
    ({ action, detail }) => ({ action, detail }),
  );

it('creates an account that can sign in', async () => {
  const input = { username: 'Dung.NV', name: 'Nguyễn Văn Dũng', role: 'driver', password: PASSWORD };
  const response = await admin('POST', '/users', input);
  expect(response.statusCode).toBe(201);
  const user = response.json();
  expect(user).toEqual({ id: user.id, username: 'dung.nv', name: 'Nguyễn Văn Dũng', role: 'driver', active: true, version: 1 });
  expect((await t.signIn('dung.nv')).statusCode).toBe(204);
  expect(await actions(user.id)).toEqual([{ action: 'create', detail: { role: 'driver' } }]);

  const again = await admin('POST', '/users', input);
  expect(again.statusCode).toBe(409);
  expect(again.json().error.message).toMatch(/đã có người dùng/);
});

it('locks at once: open sessions end and signing in is refused', async () => {
  const user = await t.addUser('nghi.viec', 'driver');
  const phone = await t.browser('nghi.viec');
  expect((await phone('GET', '/auth/me')).statusCode).toBe(200);

  const change = { name: user.name, role: 'driver', active: false, version: 1 };
  expect((await admin('PUT', `/users/${user.id}`, change)).json().active).toBe(false);
  expect((await phone('GET', '/auth/me')).statusCode).toBe(401);
  const refused = await t.signIn('nghi.viec');
  expect(refused.statusCode).toBe(403);
  expect(refused.json().error.message).toMatch(/đã bị khóa/);
  expect(refused.cookies).toEqual([]);
  // A wrong password must not reveal that the account exists.
  expect((await t.signIn('nghi.viec', 'sai-mat-khau')).statusCode).toBe(401);

  await admin('PUT', `/users/${user.id}`, { ...change, active: true, version: 2 });
  expect((await t.signIn('nghi.viec')).statusCode).toBe(204);
  expect((await actions(user.id)).map((entry) => entry.action)).toEqual(['create', 'lock', 'unlock']);
});

it('applies a new role to a session that is already open', async () => {
  const user = await t.addUser('len.kho', 'driver');
  const phone = await t.browser('len.kho');
  expect((await phone('GET', '/vehicles')).statusCode).toBe(403);
  await admin('PUT', `/users/${user.id}`, { name: 'Tên mới', role: 'warehouse', active: true, version: 1 });
  expect((await phone('GET', '/vehicles')).statusCode).toBe(200);
  expect(await actions(user.id)).toEqual([
    { action: 'create', detail: { role: 'driver' } },
    { action: 'change-role', detail: { from: 'driver', to: 'warehouse' } },
    { action: 'update', detail: { fields: ['name'] } },
  ]);
});

it('resets a password and signs the person out everywhere', async () => {
  const user = await t.addUser('quen.mk', 'driver');
  const phone = await t.browser('quen.mk');
  const response = await admin('POST', `/users/${user.id}/reset-password`, { newPassword: 'cap-lai-mat-khau' });
  expect(response.statusCode).toBe(204);
  expect((await phone('GET', '/auth/me')).statusCode).toBe(401);
  expect((await t.signIn('quen.mk')).statusCode).toBe(401);
  expect((await t.signIn('quen.mk', 'cap-lai-mat-khau')).statusCode).toBe(204);
});

it('never lets an admin lock or demote themselves', async () => {
  const { id, name } = t.users.admin;
  for (const change of [{ role: 'admin', active: false }, { role: 'driver', active: true }]) {
    expect((await admin('PUT', `/users/${id}`, { name, ...change, version: 1 })).statusCode).toBe(403);
  }
  expect((await admin('PUT', `/users/${id}`, { name: 'Chủ kho', role: 'admin', active: true, version: 1 })).statusCode).toBe(200);
});

it('does not see or change people of another organization', async () => {
  const [other] = await t.db.insert(organizations).values({ name: 'Nơi khác' }).returning();
  const stranger = await t.addUser('nguoi.la', 'driver', other!.id);
  const listed = (await admin('GET', '/users')).json() as { id: string }[];
  expect(listed.map((user) => user.id)).not.toContain(stranger.id);
  const change = { name: 'x', role: 'driver', active: false, version: 1 };
  expect((await admin('PUT', `/users/${stranger.id}`, change)).statusCode).toBe(404);
  const reset = await admin('POST', `/users/${stranger.id}/reset-password`, { newPassword: 'mat-khau-khac' });
  expect(reset.statusCode).toBe(404);
  expect((await t.signIn('nguoi.la')).statusCode).toBe(204);
});

it('refuses an old form instead of unlocking a locked account', async () => {
  const user = await t.addUser('form.cu', 'driver');
  const opened = { name: user.name, role: 'driver', active: true, version: user.version };
  await admin('PUT', `/users/${user.id}`, { ...opened, active: false });
  const stale = await admin('PUT', `/users/${user.id}`, { ...opened, name: 'Sửa tên' });
  expect(stale.statusCode).toBe(409);
  expect(stale.json().error.code).toBe('VERSION_CONFLICT');
  expect((await t.signIn('form.cu')).statusCode).toBe(403);
});
