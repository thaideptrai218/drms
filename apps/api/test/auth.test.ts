import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { AttemptLimiter } from '../src/auth/attempt-limiter.ts';
import { auditLogs, sessions } from '../src/db/schema/index.ts';
import { createTestApp, PASSWORD } from './test-app.ts';

let t: Awaited<ReturnType<typeof createTestApp>>;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());

it('signs in with a 14 day cookie that scripts and other sites cannot use', async () => {
  const response = await t.signIn(' TaiXe ');
  expect(response.statusCode).toBe(204);
  expect(response.body).toBe('');
  expect(response.cookies).toHaveLength(1);
  expect(response.cookies[0]).toMatchObject({
    name: '__Secure-drms.session_token',
    httpOnly: true,
    secure: true,
    sameSite: 'Lax',
    path: '/',
    maxAge: 14 * 24 * 60 * 60,
  });
});

it('tells the web app who is signed in, and nothing private', async () => {
  const call = await t.browser('taixe');
  const { id } = t.users.driver;
  expect((await call('GET', '/auth/me')).json()).toEqual({ id, username: 'taixe', name: 'taixe', role: 'driver' });
});

it('gives the same answer for an unknown name and a wrong password', async () => {
  const unknown = await t.signIn('khong-co');
  const wrong = await t.signIn('taixe', 'sai-mat-khau');
  expect(unknown.statusCode).toBe(401);
  expect(wrong.json()).toEqual(unknown.json());
});

it('signs out for good', async () => {
  const call = await t.browser('taixe');
  expect((await call('POST', '/auth/sign-out')).statusCode).toBe(204);
  expect((await call('GET', '/auth/me')).statusCode).toBe(401);
  expect((await call('POST', '/auth/sign-out')).statusCode).toBe(204);
});

it('keeps a session in use alive and sends the longer cookie', async () => {
  const user = await t.addUser('laixe.lau', 'driver');
  const call = await t.browser('laixe.lau');
  const inDays = (days: number) => new Date(Date.now() + days * 86_400_000);
  await t.db.update(sessions).set({ expiresAt: inDays(5) }).where(eq(sessions.userId, user.id));
  const response = await call('GET', '/auth/me');
  expect(response.cookies[0]?.maxAge).toBe(14 * 86_400);
  const [session] = await t.db.select().from(sessions).where(eq(sessions.userId, user.id));
  expect(session!.expiresAt.getTime()).toBeGreaterThan(inDays(13).getTime());

  await t.db.update(sessions).set({ expiresAt: inDays(-1) }).where(eq(sessions.userId, user.id));
  expect((await call('GET', '/auth/me')).statusCode).toBe(401);
});

it('changes the password, keeps this device and signs out the others', async () => {
  const user = await t.addUser('doi.mk', 'driver');
  const phone = await t.browser(user.username);
  const oldPhone = await t.browser(user.username);

  const wrong = await phone('POST', '/auth/change-password', { currentPassword: 'sai', newPassword: 'mat-khau-moi' });
  expect(wrong.statusCode).toBe(400);
  const right = await phone('POST', '/auth/change-password', { currentPassword: PASSWORD, newPassword: 'mat-khau-moi' });
  expect(right.statusCode).toBe(204);

  expect((await phone('GET', '/auth/me')).statusCode).toBe(200);
  expect((await oldPhone('GET', '/auth/me')).statusCode).toBe(401);
  expect((await t.signIn(user.username)).statusCode).toBe(401);
  expect((await t.signIn(user.username, 'mat-khau-moi')).statusCode).toBe(204);
  const logs = await t.db.select().from(auditLogs).where(eq(auditLogs.entityId, user.id));
  expect(logs.map((log) => log.action)).toContain('change-password');
});

it('stops password guessing on one account without touching the others', async () => {
  const user = await t.addUser('bi.do', 'driver');
  // Sent together, the way a guessing script would.
  const guesses = await Promise.all(Array.from({ length: 12 }, () => t.signIn(user.username, 'doan-bua-xem')));
  expect(guesses.filter((guess) => guess.statusCode === 401)).toHaveLength(10);
  const blocked = await t.signIn(user.username);
  expect(blocked.statusCode).toBe(429);
  expect(blocked.json().error.message).toMatch(/Chờ 5 phút/);
  expect((await t.signIn('taixe')).statusCode).toBe(204);
});

it('forgets attempts after the waiting time or a success', () => {
  let now = 0;
  const limiter = new AttemptLimiter(2, 60_000, () => now);
  const twice = () => [1, 2].forEach(() => limiter.hit('a'));
  twice();
  expect(() => limiter.hit('a')).toThrow(/1 phút/);
  now = 60_000;
  twice();
  limiter.clear('a');
  twice();
});
