import type { Role } from '@drms/shared';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { buildApp } from '../src/app.ts';
import { createTestApp } from './test-app.ts';
import { TEST_AUTH, TEST_ORIGIN } from './test-db.ts';

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
let t: TestApp;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());

const ID = '00000000-0000-4000-8000-000000000000';
/** Every guarded route and who may use it. Adding a route without adding it here fails the test below. */
const ROUTES: [string, readonly Role[]][] = [
  ['GET /auth/me', ['admin', 'warehouse', 'driver']],
  ['POST /auth/change-password', ['admin', 'warehouse', 'driver']],
  ['GET /users', ['admin', 'warehouse']],
  ['POST /users', ['admin']],
  ['PUT /users/:id', ['admin']],
  ['POST /users/:id/reset-password', ['admin']],
  ['GET /warehouses', ['admin', 'warehouse']],
  ['POST /warehouses', ['admin']],
  ['PUT /warehouses/:id', ['admin']],
  ['GET /vehicles', ['admin', 'warehouse']],
  ['POST /vehicles', ['admin']],
  ['PUT /vehicles/:id', ['admin']],
  ['GET /regions', ['admin', 'warehouse', 'driver']],
  ['POST /regions', ['admin']],
  ['PUT /regions/:id', ['admin']],
];
const PUBLIC = ['GET /health', 'GET /health/db', 'POST /auth/sign-in', 'POST /auth/sign-out'];

it('covers every route of the API', async () => {
  // printRoutes is a tree; expand it into "METHOD /path" lines.
  const found: string[] = [];
  const stack: string[] = [];
  for (const line of t.app.printRoutes({ commonPrefix: false }).split('\n')) {
    const match = /^([│ ]*)[├└]── (\S*)(?: \((.+)\))?/.exec(line);
    if (!match) continue;
    const depth = match[1]!.length / 4;
    stack.length = depth;
    stack[depth] = match[2]!;
    for (const method of match[3]?.split(', ') ?? []) {
      if (method !== 'HEAD') found.push(`${method} ${stack.join('').replace(/^\/api/, '')}`);
    }
  }
  expect(found.sort()).toEqual([...PUBLIC, ...ROUTES.map(([route]) => route)].sort());
});

it.each(['admin', 'warehouse', 'driver'] as const)('%s reaches exactly the allowed routes', async (role) => {
  const call = await t.browser(t.users[role].username);
  for (const [route, allowed] of ROUTES) {
    const [method, path] = route.split(' ') as ['GET' | 'POST' | 'PUT', string];
    // An empty body never changes anything: allowed callers get as far as validation.
    const { statusCode } = await call(method, path.replace(':id', ID), method === 'GET' ? undefined : {});
    expect(`${route} ${statusCode}`).toBe(`${route} ${!allowed.includes(role) ? 403 : method === 'GET' ? 200 : 400}`);
  }
});

it('asks strangers to sign in', async () => {
  for (const [route] of ROUTES) {
    const [method, path] = route.split(' ') as ['GET' | 'POST' | 'PUT', string];
    const url = `/api${path.replace(':id', ID)}`;
    const response = await t.app.inject({ method, url, headers: { origin: TEST_ORIGIN } });
    expect(`${route} ${response.json().error.code}`).toBe(`${route} AUTH_REQUIRED`);
  }
});

it.each([undefined, 'https://evil.example', 'null'])('refuses writes sent from %s', async (origin) => {
  const response = await t.app.inject({
    method: 'POST',
    url: '/api/auth/sign-in',
    headers: origin ? { origin } : {},
    payload: { username: 'admin', password: 'mat-khau-thu' },
  });
  expect(response.statusCode).toBe(403);
  expect(response.cookies).toEqual([]);
});

it('does not expose the built-in paths of the auth library', async () => {
  for (const url of ['/api/auth/sign-up/email', '/api/auth/update-user', '/api/auth/sign-in/email']) {
    const response = await t.app.inject({ method: 'POST', url, headers: { origin: TEST_ORIGIN }, payload: {} });
    expect(response.statusCode).toBe(404);
  }
});

it('refuses to start with a route that does not say who may use it', async () => {
  const app = await buildApp({ db: t.db, logLevel: 'silent', ...TEST_AUTH });
  expect(() => app.get('/api/forgotten', async () => ({}))).toThrow(/does not declare "access"/);
  await app.close();
});
