import { deliveryReportSchema, reportQuerySchema } from '@drms/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { actorOf, EVERYONE } from '../auth/access-control.ts';
import { withActor } from '../auth/with-actor.ts';
import type { Db } from '../db/client.ts';
import { readDeliveryReport } from '../reports/delivery-report.ts';

export const reportRoutes =
  (db: Db): FastifyPluginAsyncZod =>
  async (app) => {
    app.get('/reports/delivery', { config: { access: EVERYONE }, schema: { querystring: reportQuerySchema, response: { 200: deliveryReportSchema } } }, async (request) => {
      const actor = actorOf(request);
      return withActor(db, actor, (tx) => readDeliveryReport(tx, actor, request.query));
    });
  };
