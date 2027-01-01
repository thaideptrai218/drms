import {
  invoiceDetailSchema,
  invoiceInputSchema,
  invoiceListSchema,
  invoiceStatusInputSchema,
  invoiceStatusResultSchema,
  invoiceStatusSchema,
  newInvoiceInputSchema,
  versionedSchema,
} from '@drms/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { actorOf, EVERYONE, STAFF } from '../auth/access-control.ts';
import { withActor } from '../auth/with-actor.ts';
import type { Db } from '../db/client.ts';
import { changeStatus, createInvoice, listInvoices, readInvoice, updateInvoice } from '../invoices/invoices.ts';

const params = z.object({ id: z.uuid() });
const listQuery = z.object({
  search: z.string().trim().max(200).default(''),
  status: invoiceStatusSchema.default('waiting'),
  regionId: z.uuid().optional(),
  all: z.stringbool().default(false),
  offset: z.coerce.number().int().min(0).default(0),
});

export const invoiceRoutes =
  (db: Db): FastifyPluginAsyncZod =>
  async (app) => {
    const everyone = { config: { access: EVERYONE } };

    app.get('/invoices', { ...everyone, schema: { querystring: listQuery, response: { 200: invoiceListSchema } } }, async (request) => {
      const actor = actorOf(request);
      return withActor(db, actor, (tx) => listInvoices(tx, actor, request.query));
    });

    app.get('/invoices/:id', { ...everyone, schema: { params, response: { 200: invoiceDetailSchema } } }, async (request) => {
      const actor = actorOf(request);
      return withActor(db, actor, (tx) => readInvoice(tx, actor, request.params.id));
    });

    app.post(
      '/invoices',
      { ...everyone, schema: { body: newInvoiceInputSchema, response: { 201: params } } },
      async (request, reply) => {
        const actor = actorOf(request);
        return reply.status(201).send({ id: await withActor(db, actor, (tx) => createInvoice(tx, actor, request.body)) });
      },
    );

    app.put(
      '/invoices/:id',
      { ...everyone, schema: { params, body: invoiceInputSchema.extend(versionedSchema.shape) } },
      async (request, reply) => {
        const actor = actorOf(request);
        const { version, ...input } = request.body;
        await withActor(db, actor, (tx) => updateInvoice(tx, actor, { id: request.params.id, version }, input));
        return reply.status(204).send();
      },
    );

    app.post(
      '/invoices/status',
      { config: { access: STAFF }, schema: { body: invoiceStatusInputSchema, response: { 200: invoiceStatusResultSchema } } },
      async (request) => {
        const actor = actorOf(request);
        return withActor(db, actor, (tx) => changeStatus(tx, actor, request.body));
      },
    );
  };
