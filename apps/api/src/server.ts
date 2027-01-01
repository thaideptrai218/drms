import { buildApp } from './app.ts';
import { connectDb } from './db/client.ts';
import { readEnv } from './env.ts';
import { createGoogleRoutes } from './routing/google-routes-provider.ts';
import { spendRequest } from './routing/routing-quota.ts';

const env = readEnv();
const handle = connectDb(env.DATABASE_URL, (error) => app.log.error({ err: error }, 'idle database connection lost'));
const app = await buildApp({
  db: handle.db,
  logLevel: env.LOG_LEVEL,
  secret: env.BETTER_AUTH_SECRET,
  webOrigins: env.WEB_ORIGIN,
  routing: env.GOOGLE_MAPS_SERVER_KEY
    ? createGoogleRoutes({
        key: env.GOOGLE_MAPS_SERVER_KEY,
        spend: () => spendRequest(handle.db),
        onProblem: (detail) => app.log.warn(detail, 'google routes refused or did not answer'),
      })
    : undefined,
});
app.addHook('onClose', () => handle.close());

// A hosted database is migrated during deploy; the local one is prepared here.
if (!env.DATABASE_URL) await handle.migrate();

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void app.close().then(() => process.exit(0)));
}

await app.listen({ port: env.PORT, host: env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1' });
