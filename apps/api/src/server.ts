import { buildApp } from './app.ts';
import { connectDb } from './db/client.ts';
import { readEnv } from './env.ts';
import { createGoogleRoutes } from './routing/google-routes-provider.ts';
import type { RoutingProvider } from './routing/routing-provider.ts';
import { withKnownRoads } from './routing/known-roads.ts';
import { spendRequest } from './routing/routing-quota.ts';
import { createVietmapRoutes } from './routing/vietmap-routes-provider.ts';

/** Google gives 5,000 requests a month; the rest is a margin. */
const GOOGLE_CAP = 4_500;

const env = readEnv();
const handle = connectDb(env.DATABASE_URL, (error) => app.log.error({ err: error }, 'idle database connection lost'));
const app = await buildApp({
  db: handle.db,
  logLevel: env.LOG_LEVEL,
  secret: env.BETTER_AUTH_SECRET,
  webOrigins: env.WEB_ORIGIN,
  routing: chooseRouting(),
});

function chooseRouting(): RoutingProvider | undefined {
  const onProblem = (detail: object) => app.log.warn(detail, 'the road service refused or did not answer');
  if (env.VIETMAP_API_KEY) {
    return withKnownRoads(handle.db, createVietmapRoutes({ key: env.VIETMAP_API_KEY, spend: (cost) => spendRequest(handle.db, cost), onProblem }));
  }
  if (env.GOOGLE_MAPS_SERVER_KEY) return createGoogleRoutes({ key: env.GOOGLE_MAPS_SERVER_KEY, spend: () => spendRequest(handle.db, 1, GOOGLE_CAP), onProblem });
  return undefined;
}

app.addHook('onClose', () => handle.close());

// A hosted database is migrated during deploy; the local one is prepared here.
if (!env.DATABASE_URL) await handle.migrate();

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void app.close().then(() => process.exit(0)));
}

await app.listen({ port: env.PORT, host: env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1' });
