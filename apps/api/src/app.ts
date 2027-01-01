import helmet from '@fastify/helmet';
import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler, type ZodTypeProvider } from 'fastify-type-provider-zod';
import type { Db } from './db/client.ts';
import { registerErrorHandling } from './http/api-error.ts';
import { loggerOptions } from './http/logger-options.ts';
import { healthRoutes } from './routes/health.ts';

interface AppOptions {
  db: Db;
  logLevel: string;
  logStream?: NodeJS.WritableStream;
}

export async function buildApp({ db, logLevel, logStream }: AppOptions) {
  const app = Fastify({ logger: loggerOptions(logLevel, logStream) }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerErrorHandling(app);
  await app.register(helmet);
  // Answers depend on the signed-in user, so no proxy or browser may keep them.
  app.addHook('onRequest', async (_request, reply) => {
    reply.header('cache-control', 'no-store');
  });
  await app.register(healthRoutes(db), { prefix: '/api' });
  return app;
}
