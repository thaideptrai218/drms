import helmet from '@fastify/helmet';
import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler, type ZodTypeProvider } from 'fastify-type-provider-zod';
import { registerAccessControl } from './auth/access-control.ts';
import { type AuthConfig, createAuth } from './auth/auth.ts';
import type { Db } from './db/client.ts';
import { registerErrorHandling } from './http/api-error.ts';
import { loggerOptions } from './http/logger-options.ts';
import { createLinkOpener, type OpenMapsLink } from './links/open-maps-link.ts';
import type { RoutingProvider } from './routing/routing-provider.ts';
import { authRoutes } from './routes/auth.ts';
import { calendarRoutes } from './routes/calendar.ts';
import { customerRoutes } from './routes/customers.ts';
import { deliveryRoutes } from './routes/delivery.ts';
import { healthRoutes } from './routes/health.ts';
import { importRoutes } from './routes/imports.ts';
import { invoiceRoutes } from './routes/invoices.ts';
import { placeRoutes } from './routes/places.ts';
import { regionRoutes } from './routes/regions.ts';
import { reportRoutes } from './routes/reports.ts';
import { routingUsageRoutes } from './routes/routing-usage.ts';
import { tripRoutes } from './routes/trips.ts';
import { userRoutes } from './routes/users.ts';
import { vehicleRoutes } from './routes/vehicles.ts';
import { warehouseRoutes } from './routes/warehouses.ts';

interface AppOptions extends AuthConfig {
  db: Db;
  logLevel: string;
  logStream?: NodeJS.WritableStream;
  /** Opens Google Maps links; tests replace it. */
  openLink?: OpenMapsLink;
  /** Works out routes; without it people order the stops themselves. */
  routing?: RoutingProvider;
}

export async function buildApp({ db, logLevel, logStream, openLink = createLinkOpener(), routing, ...authConfig }: AppOptions) {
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
    placeRoutes,
    customerRoutes(db, openLink),
    invoiceRoutes(db),
    importRoutes(db),
    tripRoutes(db, openLink, routing),
    deliveryRoutes(db, routing),
    reportRoutes(db),
    calendarRoutes(db),
    routingUsageRoutes(db, Boolean(routing)),
  ];
  for (const plugin of routes) await app.register(plugin, { prefix: '/api' });
  return app;
}
