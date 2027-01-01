import { type Role, versionedSchema } from '@drms/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { actorOf, ADMIN_ONLY } from '../auth/access-control.ts';
import { type Actor, type Tx, withActor } from '../auth/with-actor.ts';
import type { Db } from '../db/client.ts';

export interface SaveTarget {
  id: string;
  version: number;
}

interface MasterData<Input extends z.ZodObject, Output extends z.ZodObject> {
  path: string;
  input: Input;
  output: Output;
  /** Who may read the list. Only admins may change it. */
  readers: readonly Role[];
  list: (tx: Tx, actor: Actor) => Promise<z.input<Output>[]>;
  /** Creates when `target` is null, otherwise replaces that version of the record. */
  save: (tx: Tx, actor: Actor, target: SaveTarget | null, input: z.output<Input>) => Promise<z.input<Output>>;
}

/** List, create and replace. There is no delete: records are switched off so old trips keep their data. */
export function masterDataRoutes<Input extends z.ZodObject, Output extends z.ZodObject>(
  db: Db,
  definition: MasterData<Input, Output>,
): FastifyPluginAsyncZod {
  // Fastify cannot work out types from schemas that are still generic; callers stay fully checked.
  const { path, input, output, readers, list, save } = definition as unknown as MasterData<z.ZodObject, z.ZodObject>;
  const params = z.object({ id: z.uuid() });

  return async (app) => {
    app.get(
      path,
      { config: { access: readers }, schema: { response: { 200: z.array(output) } } },
      async (request) => {
        const actor = actorOf(request);
        return withActor(db, actor, (tx) => list(tx, actor));
      },
    );

    app.post(
      path,
      { config: { access: ADMIN_ONLY }, schema: { body: input, response: { 201: output } } },
      async (request, reply) => {
        const actor = actorOf(request);
        return reply.status(201).send(await withActor(db, actor, (tx) => save(tx, actor, null, request.body)));
      },
    );

    app.put(
      `${path}/:id`,
      { config: { access: ADMIN_ONLY }, schema: { params, body: input.extend(versionedSchema.shape), response: { 200: output } } },
      async (request) => {
        const actor = actorOf(request);
        const { version, ...record } = request.body as SaveTarget & Record<string, unknown>;
        const target = { id: request.params.id, version };
        return withActor(db, actor, (tx) => save(tx, actor, target, record));
      },
    );
  };
}
