import { deliveryReportSchema, reportQuerySchema } from '@drms/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { actorOf, EVERYONE } from '../auth/access-control.ts';
import { withActor } from '../auth/with-actor.ts';
import type { Db } from '../db/client.ts';
import { readDeliveryReport, writeDeliveryCsv } from '../reports/delivery-report.ts';

export const reportRoutes =
  (db: Db): FastifyPluginAsyncZod =>
  async (app) => {
    app.get('/reports/delivery', { config: { access: EVERYONE }, schema: { querystring: reportQuerySchema, response: { 200: deliveryReportSchema } } }, async (request) => {
      const actor = actorOf(request);
      return withActor(db, actor, (tx) => readDeliveryReport(tx, actor, request.query));
    });

    app.get('/reports/delivery.csv', { config: { access: EVERYONE }, schema: { querystring: reportQuerySchema } }, async (request, reply) => {
      const actor = actorOf(request);
      const { from, to } = request.query;
      const csv = await withActor(db, actor, (tx) => writeDeliveryCsv(tx, actor, request.query));
      return reply.type('text/csv; charset=utf-8').header('content-disposition', `attachment; filename="bao-cao-${from}-${to}.csv"`).send(csv);
    });
  };
