import { Writable } from 'node:stream';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { buildApp } from '../src/app.ts';
import type { DbHandle } from '../src/db/client.ts';
import { organizations } from '../src/db/schema/index.ts';
import { createTestApp } from './test-app.ts';
import { createTestDb, TEST_AUTH } from './test-db.ts';

let handle: DbHandle;
let app: Awaited<ReturnType<typeof buildApp>>;
let logs = '';

beforeAll(async () => {
  handle = await createTestDb();
  const logStream = new Writable({
    write(chunk, _encoding, done) {
      logs += String(chunk);
      done();
    },
  });
  app = await buildApp({ db: handle.db, logLevel: 'info', logStream, ...TEST_AUTH });
  app.get('/api/echo', { config: { access: 'public' }, schema: { querystring: z.object({ page: z.coerce.number() }) } }, async () => ({}));
  app.get('/api/crash', { config: { access: 'public' } }, async () => {
    throw Object.assign(new Error('insert failed\nparams: 0900000001'), { detail: 'Key (phone)=(0900000001)' });
  });
});

afterAll(async () => {
  await app.close();
  await handle.close();
});

/** A validly signed cookie, so that the session has to be looked up. */
async function sessionCookie() {
  const t = await createTestApp();
  const [cookie] = (await t.signIn('admin')).cookies;
  await t.close();
  return `${cookie!.name}=${cookie!.value}`;
}

describe('health', () => {
  it('answers and is never cached', async () => {
    const response = await app.inject('/api/health');
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok' });
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('reads the migrated database', async () => {
    expect((await app.inject('/api/health/db')).statusCode).toBe(200);
    const [row] = await handle.db.insert(organizations).values({ name: 'Kho thử' }).returning();
    expect(row?.createdAt).toBeInstanceOf(Date);
  });

  it('stays up when the database is down, and says so', async () => {
    const broken = await createTestDb();
    await broken.close();
    const offline = await buildApp({ db: broken.db, logLevel: 'silent', ...TEST_AUTH });
    expect((await offline.inject('/api/health')).statusCode).toBe(200);
    const response = await offline.inject('/api/health/db');
    expect(response.statusCode).toBe(503);
    expect(response.json().error.code).toBe('DATABASE_UNAVAILABLE');
    const guarded = await offline.inject({ url: '/api/auth/me', headers: { cookie: await sessionCookie() } });
    expect(guarded.json().error.code).toBe('DATABASE_UNAVAILABLE');
    await offline.close();
  });
});

describe('errors', () => {
  it.each([
    ['/api/nothing-here', 404, 'NOT_FOUND'],
    ['/api/echo?page=abc', 400, 'VALIDATION_FAILED'],
    ['/api/crash', 500, 'INTERNAL'],
  ])('%s returns %i %s', async (url, status, code) => {
    const response = await app.inject(url);
    expect(response.statusCode).toBe(status);
    expect(response.json().error.code).toBe(code);
    expect(response.body).not.toContain('0900000001');
  });
});

it('keeps customer data and cookies out of the log', async () => {
  await app.inject({ url: '/api/echo?page=1&q=0900000001', headers: { cookie: 'session=secret-cookie' } });
  await app.inject('/api/crash');
  expect(logs).toContain('/api/echo');
  expect(logs).toContain('insert failed');
  expect(logs).not.toContain('0900000001');
  expect(logs).not.toContain('secret-cookie');
});
