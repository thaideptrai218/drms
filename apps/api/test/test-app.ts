import type { Role } from '@drms/shared';
import type { InjectOptions } from 'fastify';
import { buildApp } from '../src/app.ts';
import { createUser } from '../src/auth/user-accounts.ts';
import { organizations } from '../src/db/schema/index.ts';
import type { OpenMapsLink } from '../src/links/open-maps-link.ts';
import type { RoutingProvider } from '../src/routing/routing-provider.ts';
import { createTestDb, TEST_AUTH, TEST_ORIGIN } from './test-db.ts';

export const PASSWORD = 'mat-khau-thu';

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

/** The real app on an in-memory database, with one organization and one person per role. */
export async function createTestApp({ openLink, routing, origin = TEST_ORIGIN }: { openLink?: OpenMapsLink; routing?: RoutingProvider; origin?: string } = {}) {
  const handle = await createTestDb();
  const app = await buildApp({ db: handle.db, logLevel: 'silent', openLink, routing, ...TEST_AUTH, webOrigins: [origin] });
  const [org] = await handle.db.insert(organizations).values({ name: 'Kho thử' }).returning();
  const author = { id: null, orgId: org!.id };

  const addUser = (username: string, role: Role, orgId = org!.id) =>
    handle.db.transaction((tx) => createUser(tx, { ...author, orgId }, { username, name: username, role, password: PASSWORD }));

  const signIn = (username: string, password = PASSWORD) =>
    app.inject({
      method: 'POST',
      url: '/api/auth/sign-in',
      headers: { origin },
      payload: { username, password },
    });

  /** A browser that keeps its session cookie. */
  async function browser(username: string, password = PASSWORD) {
    const jar = new Map<string, string>();
    const keep = (response: Awaited<ReturnType<typeof signIn>>) => {
      for (const { name, value } of response.cookies) jar.set(name, value);
      return response;
    };
    keep(await signIn(username, password));
    return async (method: Method, path: string, payload?: InjectOptions['payload'], extra: Record<string, string> = {}) => {
      const headers = { ...extra, origin, cookie: [...jar].map((pair) => pair.join('=')).join('; ') };
      return keep(await app.inject({ method, url: `/api${path}`, headers, ...(payload && { payload }) }));
    };
  }

  const users = {
    admin: await addUser('admin', 'admin'),
    warehouse: await addUser('kho', 'warehouse'),
    driver: await addUser('taixe', 'driver'),
  };
  const close = async () => {
    await app.close();
    await handle.close();
  };
  return { app, db: handle.db, orgId: org!.id, users, addUser, signIn, browser, close };
}
