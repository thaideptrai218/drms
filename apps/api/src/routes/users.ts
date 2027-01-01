import { createUserSchema, resetPasswordSchema, updateUserSchema, userSchema } from '@drms/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { actorOf, ADMIN_ONLY, STAFF } from '../auth/access-control.ts';
import { createUser, listUsers, resetPassword, updateUser } from '../auth/user-accounts.ts';
import { withActor } from '../auth/with-actor.ts';
import type { Db } from '../db/client.ts';

const params = z.object({ id: z.uuid() });

export const userRoutes =
  (db: Db): FastifyPluginAsyncZod =>
  async (app) => {
    app.get(
      '/users',
      { config: { access: STAFF }, schema: { response: { 200: z.array(userSchema) } } },
      async (request) => {
        const actor = actorOf(request);
        return withActor(db, actor, (tx) => listUsers(tx, actor));
      },
    );

    app.post(
      '/users',
      { config: { access: ADMIN_ONLY }, schema: { body: createUserSchema, response: { 201: userSchema } } },
      async (request, reply) => {
        const actor = actorOf(request);
        return reply.status(201).send(await withActor(db, actor, (tx) => createUser(tx, actor, request.body)));
      },
    );

    app.put(
      '/users/:id',
      { config: { access: ADMIN_ONLY }, schema: { params, body: updateUserSchema, response: { 200: userSchema } } },
      async (request) => {
        const actor = actorOf(request);
        return withActor(db, actor, (tx) => updateUser(tx, actor, request.params.id, request.body));
      },
    );

    app.post(
      '/users/:id/reset-password',
      { config: { access: ADMIN_ONLY }, schema: { params, body: resetPasswordSchema, response: { 204: z.null() } } },
      async (request, reply) => {
        const actor = actorOf(request);
        await withActor(db, actor, (tx) => resetPassword(tx, actor, request.params.id, request.body.newPassword));
        return reply.status(204).send(null);
      },
    );
  };
