import {
  CUSTOMER_FILTERS,
  customerDetailSchema,
  customerInputSchema,
  customerListSchema,
  locationInputSchema,
  MAX_PHOTO_BYTES,
  missingPhotosInputSchema,
  missingPhotosSchema,
  newCustomerInputSchema,
  resolveLinksResultSchema,
  versionedSchema,
} from '@drms/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { actorOf, EVERYONE, STAFF } from '../auth/access-control.ts';
import { withActor } from '../auth/with-actor.ts';
import {
  archiveCustomer,
  createCustomer,
  listCustomers,
  listMissingPhotos,
  readCustomer,
  readPhoto,
  saveCustomer,
  saveImportedPhoto,
  savePhoto,
} from '../customers/customers.ts';
import { resolveWaitingLinks, retryFailedLinks, setLocation } from '../customers/locations.ts';
import type { Db } from '../db/client.ts';
import { ApiError } from '../http/api-error.ts';
import type { OpenMapsLink } from '../links/open-maps-link.ts';

const params = z.object({ id: z.uuid() });
const created = z.object({ id: z.uuid() });
const listQuery = z.object({
  search: z.string().trim().max(200).default(''),
  filter: z.enum(CUSTOMER_FILTERS).default('all'),
  offset: z.coerce.number().int().min(0).default(0),
});

const isJpeg = (body: unknown): body is Buffer => Buffer.isBuffer(body) && body.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));

export const customerRoutes =
  (db: Db, openLink: OpenMapsLink): FastifyPluginAsyncZod =>
  async (app) => {
    const everyone = { config: { access: EVERYONE } };
    const staff = { config: { access: STAFF } };

    app.get('/customers', { ...everyone, schema: { querystring: listQuery, response: { 200: customerListSchema } } }, async (request) => {
      const actor = actorOf(request);
      return withActor(db, actor, (tx) => listCustomers(tx, actor, request.query));
    });

    app.get('/customers/:id', { ...everyone, schema: { params, response: { 200: customerDetailSchema } } }, async (request) => {
      const actor = actorOf(request);
      return withActor(db, actor, (tx) => readCustomer(tx, actor, request.params.id));
    });

    app.post('/customers', { ...everyone, schema: { body: newCustomerInputSchema, response: { 201: created } } }, async (request, reply) => {
      const actor = actorOf(request);
      const id = await withActor(db, actor, (tx) => createCustomer(tx, actor, request.body));
      return reply.status(201).send({ id });
    });

    app.put(
      '/customers/:id',
      { ...everyone, schema: { params, body: customerInputSchema.extend(versionedSchema.shape) } },
      async (request, reply) => {
        const actor = actorOf(request);
        const { version, ...input } = request.body;
        await withActor(db, actor, (tx) => saveCustomer(tx, actor, { id: request.params.id, version }, input));
        return reply.status(204).send();
      },
    );

    app.put(
      '/customers/:id/active',
      { ...staff, schema: { params, body: versionedSchema.extend({ active: z.boolean() }) } },
      async (request, reply) => {
        const actor = actorOf(request);
        const { version, active } = request.body;
        await withActor(db, actor, (tx) => archiveCustomer(tx, actor, { id: request.params.id, version }, active));
        return reply.status(204).send();
      },
    );

    app.put(
      '/customers/:id/points/:pointId/location',
      { ...everyone, schema: { params: params.extend({ pointId: z.uuid() }), body: locationInputSchema } },
      async (request, reply) => {
        const { id: customerId, pointId } = request.params;
        await setLocation(db, actorOf(request), openLink, { customerId, pointId }, request.body);
        return reply.status(204).send();
      },
    );

    app.post('/customers/links/open', { ...everyone, schema: { response: { 200: resolveLinksResultSchema } } }, async (request) =>
      resolveWaitingLinks(db, actorOf(request), openLink),
    );

    app.post('/customers/links/retry', { ...everyone }, async (request, reply) => {
      const actor = actorOf(request);
      await withActor(db, actor, (tx) => retryFailedLinks(tx, actor));
      return reply.status(204).send();
    });

    app.addContentTypeParser('image/jpeg', { parseAs: 'buffer', bodyLimit: MAX_PHOTO_BYTES }, (_request, body, done) => done(null, body));

    app.get('/customers/:id/photo', { ...everyone, schema: { params } }, async (request, reply) => {
      const actor = actorOf(request);
      const jpeg = await withActor(db, actor, (tx) => readPhoto(tx, actor, request.params.id));
      // The address carries the photo's stamp, so a new photo has a new address.
      return reply.type('image/jpeg').header('cache-control', 'private, max-age=31536000, immutable').send(Buffer.from(jpeg));
    });

    app.post(
      '/customers/photos/missing',
      { ...everyone, schema: { body: missingPhotosInputSchema, response: { 200: missingPhotosSchema } } },
      async (request) => {
        const actor = actorOf(request);
        return withActor(db, actor, (tx) => listMissingPhotos(tx, actor, request.body.codes));
      },
    );

    const photoQuery = z.object({ imported: z.literal('true').optional() });
    app.put('/customers/:id/photo', { ...everyone, bodyLimit: MAX_PHOTO_BYTES, schema: { params, querystring: photoQuery } }, async (request, reply) => {
      const actor = actorOf(request);
      const { body } = request;
      if (!isJpeg(body)) throw new ApiError('VALIDATION_FAILED', 'Ảnh không đọc được. Chụp lại hoặc chọn ảnh khác.');
      await withActor(db, actor, (tx) => (request.query.imported ? saveImportedPhoto : savePhoto)(tx, actor, request.params.id, body));
      return reply.status(204).send();
    });

    app.delete('/customers/:id/photo', { ...everyone, schema: { params } }, async (request, reply) => {
      const actor = actorOf(request);
      await withActor(db, actor, (tx) => savePhoto(tx, actor, request.params.id, null));
      return reply.status(204).send();
    });
  };
