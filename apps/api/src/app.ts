import helmet from '@fastify/helmet';
import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler, type ZodTypeProvider } from 'fastify-type-provider-zod';
import { registerAccessControl } from './auth/access-control.ts';
import { type AuthConfig, createAuth } from './auth/auth.ts';
import type { Db } from './db/client.ts';
import { registerErrorHandling } from './http/api-error.ts';
import { loggerOptions } from './http/logger-options.ts';
import { authRoutes } from './routes/auth.ts';
import { healthRoutes } from './routes/health.ts';
import { regionRoutes } from './routes/regions.ts';
import { userRoutes } from './routes/users.ts';
import { vehicleRoutes } from './routes/vehicles.ts';
import { warehouseRoutes } from './routes/warehouses.ts';

interface AppOptions extends AuthConfig {
  db: Db;
  logLevel: string;
  logStream?: NodeJS.WritableStream;
}

export async function buildApp({ db, logLevel, logStream, ...authConfig }: AppOptions) {
  const app = Fastify({ logger: loggerOptions(logLevel, logStream) }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerErrorHandling(app);
  await app.register(helmet);
  // Answers depend on the signed-in user, so no proxy or browser may keep them.
  app.addHook('onRequest', async (_request, reply) => {
    reply.header('cache-control', 'no-store');
  });
  const auth = createAuth(db, { ...authConfig, onError: (error) => app.log.error({ err: error }, 'auth failed') });
  registerAccessControl(app, auth, authConfig.webOrigins);
  const routes = [
    healthRoutes(db),
    authRoutes(db, auth),
    userRoutes(db),
    warehouseRoutes(db),
    vehicleRoutes(db),
    regionRoutes(db),
  ];
  for (const plugin of routes) await app.register(plugin, { prefix: '/api' });
  return app;
}
