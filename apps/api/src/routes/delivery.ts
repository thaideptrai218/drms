import {
  completeInputSchema,
  deliveryEventSchema,
  driverTripSchema,
  officeResultSchema,
  recordedEventSchema,
  reorderInputSchema,
  replanInputSchema,
  replanSchema,
  returnInputSchema,
  returnPlanSchema,
  roadsInputSchema,
  roadsSchema,
  historySchema,
  reviewQuerySchema,
  reviewsSchema,
  versionedSchema,
} from '@drms/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { actorOf, ADMIN_ONLY, EVERYONE, STAFF } from '../auth/access-control.ts';
import { withActor } from '../auth/with-actor.ts';
import type { Db } from '../db/client.ts';
import { completeTrip, readDriverTrip, reorderTrip, startTrip } from '../delivery/drive-trip.ts';
import { listReviews, recordOfficeResult } from '../delivery/office-result.ts';
import { planReturn, replanTrip, roadsOf } from '../delivery/replan-trip.ts';
import { readInvoiceHistory } from '../delivery/results.ts';
import { recordEvent } from '../delivery/record-event.ts';
import type { RoutingProvider } from '../routing/routing-provider.ts';

const params = z.object({ id: z.uuid() });

/** Driving a trip, and settling what does not add up afterwards. */
export const deliveryRoutes =
  (db: Db, routing?: RoutingProvider): FastifyPluginAsyncZod =>
  async (app) => {
    // Anybody may drive; that it is their own trip is checked next to the data.
    const everyone = { config: { access: EVERYONE } };

    app.get('/trips/:id/drive', { ...everyone, schema: { params, response: { 200: driverTripSchema } } }, async (request) => {
      const actor = actorOf(request);
      return withActor(db, actor, (tx) => readDriverTrip(tx, actor, request.params.id));
    });

    app.post('/trips/:id/start', { ...everyone, schema: { params, body: versionedSchema, response: { 200: driverTripSchema } } }, async (request) => {
      const actor = actorOf(request);
      const { id } = request.params;
      return withActor(db, actor, async (tx) => {
        await startTrip(tx, actor, { id, version: request.body.version });
        return readDriverTrip(tx, actor, id);
      });
    });

    app.post('/trips/:id/events', { ...everyone, schema: { params, body: deliveryEventSchema, response: { 200: recordedEventSchema } } }, async (request) => {
      const actor = actorOf(request);
      return { verdict: await withActor(db, actor, (tx) => recordEvent(tx, actor, request.params.id, request.body)) };
    });

    app.put(
      '/trips/:id/drive/order',
      { ...everyone, schema: { params, body: reorderInputSchema, response: { 200: z.object({ routeNo: z.int() }) } } },
      async (request) => {
        const actor = actorOf(request);
        return { routeNo: await withActor(db, actor, (tx) => reorderTrip(tx, actor, request.params.id, request.body)) };
      },
    );

    // These only look: nothing changes until the driver chooses.
    app.post('/trips/:id/drive/replan', { ...everyone, schema: { params, body: replanInputSchema, response: { 200: replanSchema } } }, (request) =>
      replanTrip(db, actorOf(request), routing, request.params.id, request.body),
    );

    app.post('/trips/:id/drive/return', { ...everyone, schema: { params, body: returnInputSchema, response: { 200: returnPlanSchema } } }, (request) =>
      planReturn(db, actorOf(request), routing, request.params.id, request.body),
    );

    app.post('/trips/:id/drive/roads', { ...everyone, schema: { params, body: roadsInputSchema, response: { 200: roadsSchema } } }, (request) =>
      roadsOf(db, actorOf(request), routing, request.params.id, request.body),
    );

    app.post('/trips/:id/complete', { ...everyone, schema: { params, body: completeInputSchema } }, async (request, reply) => {
      const actor = actorOf(request);
      await withActor(db, actor, (tx) => completeTrip(tx, actor, request.params.id, request.body));
      return reply.status(204).send();
    });

    app.get('/reviews', { config: { access: STAFF }, schema: { querystring: reviewQuerySchema, response: { 200: reviewsSchema } } }, async (request) => {
      const actor = actorOf(request);
      return withActor(db, actor, (tx) => listReviews(tx, actor, request.query.state));
    });

    app.get('/invoices/:id/history', { ...everyone, schema: { params, response: { 200: historySchema } } }, async (request) => {
      const actor = actorOf(request);
      return withActor(db, actor, (tx) => readInvoiceHistory(tx, actor, request.params.id));
    });

    app.post('/trips/:id/results', { config: { access: ADMIN_ONLY }, schema: { params, body: officeResultSchema } }, async (request, reply) => {
      const actor = actorOf(request);
      await withActor(db, actor, (tx) => recordOfficeResult(tx, actor, request.params.id, request.body));
      return reply.status(204).send();
    });
  };
