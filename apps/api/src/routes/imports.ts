import {
  customerImportInputSchema,
  customerPreviewInputSchema,
  importKindSchema,
  importPreviewSchema,
  importSummarySchema,
  invoiceImportInputSchema,
  invoicePreviewInputSchema,
  undoResultSchema,
} from '@drms/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { actorOf, EVERYONE } from '../auth/access-control.ts';
import { type Actor, type Tx, withActor } from '../auth/with-actor.ts';
import type { Db } from '../db/client.ts';
import {
  importCustomers,
  importInvoices,
  importItems,
  listImports,
  previewCustomers,
  previewInvoices,
  undoImport,
} from '../imports/run-import.ts';

/** Room for 5,000 lines of the columns we read. */
const bodyLimit = 6 * 1024 * 1024;
const params = z.object({ id: z.uuid() });

const summaryOf = async (tx: Tx, actor: Actor, id: string) => (await listImports(tx, actor, { id }))[0]!;

export const importRoutes =
  (db: Db): FastifyPluginAsyncZod =>
  async (app) => {
    const everyone = { config: { access: EVERYONE } };
    const preview = { 200: importPreviewSchema };
    const summary = { 201: importSummarySchema };

    app.post(
      '/imports/customers/preview',
      { ...everyone, bodyLimit, schema: { body: customerPreviewInputSchema, response: preview } },
      async (request) => {
        const actor = actorOf(request);
        const entries = await withActor(db, actor, (tx) => previewCustomers(tx, actor, request.body.rows));
        return { items: entries.map(({ item }) => item) };
      },
    );

    app.post(
      '/imports/invoices/preview',
      { ...everyone, bodyLimit, schema: { body: invoicePreviewInputSchema, response: preview } },
      async (request) => {
        const actor = actorOf(request);
        const entries = await withActor(db, actor, (tx) => previewInvoices(tx, actor, request.body.rows));
        return { items: entries.map(({ item }) => item) };
      },
    );

    app.post(
      '/imports/customers',
      { ...everyone, bodyLimit, schema: { body: customerImportInputSchema, response: summary } },
      async (request, reply) => {
        const actor = actorOf(request);
        const { fileName, rows } = request.body;
        const result = await withActor(db, actor, async (tx) => summaryOf(tx, actor, await importCustomers(tx, actor, fileName, rows)));
        return reply.status(201).send(result);
      },
    );

    app.post(
      '/imports/invoices',
      { ...everyone, bodyLimit, schema: { body: invoiceImportInputSchema, response: summary } },
      async (request, reply) => {
        const actor = actorOf(request);
        const { fileName, rows, answers } = request.body;
        const result = await withActor(db, actor, async (tx) =>
          summaryOf(tx, actor, await importInvoices(tx, actor, fileName, rows, answers)),
        );
        return reply.status(201).send(result);
      },
    );

    app.get(
      '/imports',
      { ...everyone, schema: { querystring: z.object({ kind: importKindSchema }), response: { 200: z.array(importSummarySchema) } } },
      async (request) => {
        const actor = actorOf(request);
        return withActor(db, actor, (tx) => listImports(tx, actor, { kind: request.query.kind }));
      },
    );

    app.get('/imports/:id/items', { ...everyone, schema: { params, response: { 200: importPreviewSchema } } }, async (request) => {
      const actor = actorOf(request);
      return { items: await withActor(db, actor, (tx) => importItems(tx, actor, request.params.id)) };
    });

    app.post('/imports/:id/undo', { ...everyone, schema: { params, response: { 200: undoResultSchema } } }, async (request) => {
      const actor = actorOf(request);
      return withActor(db, actor, (tx) => undoImport(tx, actor, request.params.id));
    });
  };
