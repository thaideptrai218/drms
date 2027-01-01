import {
  addInvoicesInputSchema,
  addInvoicesResultSchema,
  computedRouteSchema,
  computeRouteInputSchema,
  coordinatesSchema,
  newTripInputSchema,
  openLinkInputSchema,
  removeInvoicesInputSchema,
  saveRouteInputSchema,
  scanCatalogSchema,
  tripDetailSchema,
  tripInputSchema,
  tripListSchema,
  versionedSchema,
} from '@drms/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { actorOf, EVERYONE } from '../auth/access-control.ts';
import { withActor } from '../auth/with-actor.ts';
import { readLinkLocation } from '../customers/locations.ts';
import type { Db } from '../db/client.ts';
import type { OpenMapsLink } from '../links/open-maps-link.ts';
import type { RoutingProvider } from '../routing/routing-provider.ts';
import { readScanCatalog } from '../trips/scan-catalog.ts';
import { addInvoices, removeInvoices } from '../trips/trip-invoices.ts';
import { computeRoute, saveRoute } from '../trips/trip-route.ts';
import { cancelTrip, createTrip, listTrips, markSeen, readTrip, updateTrip } from '../trips/trips.ts';

const params = z.object({ id: z.uuid() });

export const tripRoutes =
  (db: Db, openLink: OpenMapsLink, routing: RoutingProvider | undefined): FastifyPluginAsyncZod =>
  async (app) => {
    // Who may touch which trip depends on the trip, so it is decided next to the data.
    const everyone = { config: { access: EVERYONE } };

    app.get(
      '/trips',
      { ...everyone, schema: { querystring: z.object({ assigneeId: z.uuid().optional() }), response: { 200: tripListSchema } } },
      async (request) => {
        const actor = actorOf(request);
        return withActor(db, actor, (tx) => listTrips(tx, actor, request.query.assigneeId));
      },
    );

    app.get('/trips/:id', { ...everyone, schema: { params, response: { 200: tripDetailSchema } } }, async (request) => {
      const actor = actorOf(request);
      return withActor(db, actor, (tx) => readTrip(tx, actor, request.params.id));
    });

    app.post('/trips', { ...everyone, schema: { body: newTripInputSchema, response: { 201: params } } }, async (request, reply) => {
      const actor = actorOf(request);
      return reply.status(201).send({ id: await withActor(db, actor, (tx) => createTrip(tx, actor, request.body)) });
    });

    app.put('/trips/:id', { ...everyone, schema: { params, body: tripInputSchema.extend(versionedSchema.shape) } }, async (request, reply) => {
      const actor = actorOf(request);
      const { version, ...input } = request.body;
      await withActor(db, actor, (tx) => updateTrip(tx, actor, { id: request.params.id, version }, input));
      return reply.status(204).send();
    });

    app.post('/trips/:id/cancel', { ...everyone, schema: { params, body: versionedSchema } }, async (request, reply) => {
      const actor = actorOf(request);
      await withActor(db, actor, (tx) => cancelTrip(tx, actor, { id: request.params.id, version: request.body.version }));
      return reply.status(204).send();
    });

    app.post('/trips/:id/seen', { ...everyone, schema: { params } }, async (request, reply) => {
      const actor = actorOf(request);
      await withActor(db, actor, (tx) => markSeen(tx, actor, request.params.id));
      return reply.status(204).send();
    });

    app.post(
      '/trips/:id/invoices',
      { ...everyone, schema: { params, body: addInvoicesInputSchema, response: { 200: addInvoicesResultSchema } } },
      async (request) => {
        const actor = actorOf(request);
        return withActor(db, actor, (tx) => addInvoices(tx, actor, request.params.id, request.body.items));
      },
    );

    app.post('/trips/:id/invoices/remove', { ...everyone, schema: { params, body: removeInvoicesInputSchema } }, async (request, reply) => {
      const actor = actorOf(request);
      await withActor(db, actor, (tx) => removeInvoices(tx, actor, request.params.id, request.body.ids));
      return reply.status(204).send();
    });

    app.post(
      '/trips/:id/route/compute',
      { ...everyone, schema: { params, body: computeRouteInputSchema, response: { 200: computedRouteSchema } } },
      async (request) => computeRoute(db, actorOf(request), routing, request.params.id, request.body),
    );

    app.put('/trips/:id/route', { ...everyone, schema: { params, body: saveRouteInputSchema } }, async (request, reply) => {
      const actor = actorOf(request);
      const { version, source, order } = request.body;
      await withActor(db, actor, (tx) => saveRoute(tx, actor, { id: request.params.id, version }, source, order));
      return reply.status(204).send();
    });

    app.get('/scan/catalog', { ...everyone, schema: { response: { 200: scanCatalogSchema } } }, async (request) => {
      const actor = actorOf(request);
      return withActor(db, actor, (tx) => readScanCatalog(tx, actor));
    });

    app.post('/scan/open-link', { ...everyone, schema: { body: openLinkInputSchema, response: { 200: coordinatesSchema } } }, async (request) =>
      readLinkLocation(openLink, request.body.link),
    );
  };
