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
  ['GET /places', ['admin', 'warehouse', 'driver']],
  ['POST /regions', ['admin']],
  ['PUT /regions/:id', ['admin']],
  ['GET /customers', ['admin', 'warehouse', 'driver']],
  ['GET /customers/:id', ['admin', 'warehouse', 'driver']],
  ['POST /customers', ['admin', 'warehouse', 'driver']],
  ['PUT /customers/:id', ['admin', 'warehouse', 'driver']],
  ['PUT /customers/:id/active', ['admin', 'warehouse']],
  ['PUT /customers/:id/points/:pointId/location', ['admin', 'warehouse', 'driver']],
  ['GET /customers/:id/photo', ['admin', 'warehouse', 'driver']],
  ['PUT /customers/:id/photo', ['admin', 'warehouse', 'driver']],
  ['DELETE /customers/:id/photo', ['admin', 'warehouse', 'driver']],
  ['POST /customers/photos/missing', ['admin', 'warehouse', 'driver']],
  ['POST /customers/links/open', ['admin', 'warehouse', 'driver']],
  ['POST /customers/links/retry', ['admin', 'warehouse', 'driver']],
  ['GET /invoices', ['admin', 'warehouse', 'driver']],
  ['GET /invoices/:id', ['admin', 'warehouse', 'driver']],
  ['POST /invoices', ['admin', 'warehouse', 'driver']],
  ['PUT /invoices/:id', ['admin', 'warehouse', 'driver']],
  ['POST /invoices/status', ['admin', 'warehouse']],
  ['GET /imports', ['admin', 'warehouse', 'driver']],
  ['GET /imports/:id/items', ['admin', 'warehouse', 'driver']],
  ['POST /imports/customers/preview', ['admin', 'warehouse', 'driver']],
  ['POST /imports/customers', ['admin', 'warehouse', 'driver']],
  ['POST /imports/invoices/preview', ['admin', 'warehouse', 'driver']],
  ['POST /imports/invoices', ['admin', 'warehouse', 'driver']],
  ['POST /imports/:id/undo', ['admin', 'warehouse', 'driver']],
  ['GET /trips', ['admin', 'warehouse', 'driver']],
  ['GET /trips/:id', ['admin', 'warehouse', 'driver']],
  ['POST /trips', ['admin', 'warehouse', 'driver']],
  ['PUT /trips/:id', ['admin', 'warehouse', 'driver']],
  ['POST /trips/:id/cancel', ['admin', 'warehouse', 'driver']],
  ['POST /trips/:id/seen', ['admin', 'warehouse', 'driver']],
  ['POST /trips/:id/route/compute', ['admin', 'warehouse', 'driver']],
  ['PUT /trips/:id/route', ['admin', 'warehouse', 'driver']],
  ['POST /trips/:id/invoices', ['admin', 'warehouse', 'driver']],
  ['GET /trips/:id/drive', ['admin', 'warehouse', 'driver']],
  ['POST /trips/:id/start', ['admin', 'warehouse', 'driver']],
  ['POST /trips/:id/events', ['admin', 'warehouse', 'driver']],
  ['PUT /trips/:id/drive/order', ['admin', 'warehouse', 'driver']],
  ['POST /trips/:id/drive/replan', ['admin', 'warehouse', 'driver']],
  ['POST /trips/:id/drive/return', ['admin', 'warehouse', 'driver']],
  ['POST /trips/:id/drive/roads', ['admin', 'warehouse', 'driver']],
  ['POST /trips/:id/complete', ['admin', 'warehouse', 'driver']],
  ['GET /reports/delivery', ['admin', 'warehouse', 'driver']],
  ['GET /reports/delivery.csv', ['admin', 'warehouse', 'driver']],
  ['GET /calendar', ['admin', 'warehouse', 'driver']],
  ['POST /calendar', ['admin']],
  ['DELETE /calendar/:id', ['admin']],
  ['GET /routing/usage', ['admin', 'warehouse']],
  ['PUT /routing/cap', ['admin']],
  ['GET /reviews', ['admin', 'warehouse']],
  ['GET /invoices/:id/history', ['admin', 'warehouse', 'driver']],
  ['POST /trips/:id/results', ['admin']],
  ['POST /trips/:id/invoices/remove', ['admin', 'warehouse', 'driver']],
  ['GET /scan/catalog', ['admin', 'warehouse', 'driver']],
  ['POST /scan/open-link', ['admin', 'warehouse', 'driver']],
];
type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';
const addressOf = (path: string) => path.replace(/:\w+/g, ID).replace(/^\/imports$/, '/imports?kind=invoices').replace(/^\/reports\/.+$/, '$&?from=2027-01-01&to=2027-01-02');
/** What an allowed person gets for an unknown id or an empty body, when it is not 200 (GET) or 400. */
const ANSWER: Record<string, number> = {
  'GET /customers/:id': 404,
  'GET /customers/:id/photo': 404,
  'DELETE /customers/:id/photo': 404,
  'POST /customers/links/open': 200,
  'POST /customers/links/retry': 204,
  'GET /invoices/:id': 404,
  'GET /invoices/:id/history': 404,
  'GET /imports/:id/items': 404,
  'POST /imports/:id/undo': 404,
  'DELETE /calendar/:id': 404,
  'GET /trips/:id': 404,
  'GET /trips/:id/drive': 404,
  'POST /trips/:id/seen': 404,
};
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
    const [method, path] = route.split(' ') as [Method, string];
    // An empty body never changes anything: allowed callers get as far as validation.
    const { statusCode } = await call(method, addressOf(path), method === 'GET' ? undefined : {});
    expect(`${route} ${statusCode}`).toBe(`${route} ${!allowed.includes(role) ? 403 : (ANSWER[route] ?? (method === 'GET' ? 200 : 400))}`);
  }
});

it('asks strangers to sign in', async () => {
  for (const [route] of ROUTES) {
    const [method, path] = route.split(' ') as [Method, string];
    const url = `/api${addressOf(path)}`;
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
