import { healthSchema } from '@drms/shared';
import { sql } from 'drizzle-orm';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { Db } from '../db/client.ts';
import { ApiError } from '../http/api-error.ts';

export const healthRoutes =
  (db: Db): FastifyPluginAsyncZod =>
  async (app) => {
    const options = { config: { access: 'public' as const }, schema: { response: { 200: healthSchema } } };
    // Used by Render and by the web app to wake the server; must stay free of database calls.
    app.get('/health', options, async () => ({ status: 'ok' as const }));

    app.get('/health/db', options, async () => {
      try {
        await db.execute(sql`select 1`);
      } catch (error) {
        throw new ApiError('DATABASE_UNAVAILABLE', 'Chưa kết nối được cơ sở dữ liệu. Thử lại sau ít phút.', {
          cause: error,
        });
      }
      return { status: 'ok' as const };
    });
  };
