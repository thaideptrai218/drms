import { routingCapSchema, routingUsageSchema } from '@drms/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { actorOf, ADMIN_ONLY, STAFF } from '../auth/access-control.ts';
import { withActor } from '../auth/with-actor.ts';
import type { Db } from '../db/client.ts';
import { routingSettings } from '../db/schema/index.ts';
import { writeAudit } from '../db/write-audit.ts';
import { readUsage } from '../routing/routing-quota.ts';

/** How much of the free allowance of the road service is used, and where the app stops. */
export const routingUsageRoutes =
  (db: Db, ready: boolean): FastifyPluginAsyncZod =>
  async (app) => {
    app.get('/routing/usage', { config: { access: STAFF }, schema: { response: { 200: routingUsageSchema } } }, async (request) => ({
      ready,
      ...(await withActor(db, actorOf(request), (tx) => readUsage(tx))),
    }));

    app.put('/routing/cap', { config: { access: ADMIN_ONLY }, schema: { body: routingCapSchema } }, async (request, reply) => {
      const actor = actorOf(request);
      const { cap } = request.body;
      await withActor(db, actor, async (tx) => {
        const { cap: before } = await readUsage(tx);
        await tx.insert(routingSettings).values({ monthlyCap: cap }).onConflictDoUpdate({ target: routingSettings.id, set: { monthlyCap: cap } });
        await writeAudit(tx, actor, { action: 'set-routing-cap', entityType: 'organization', entityId: actor.orgId, detail: { from: before, to: cap } });
      });
      return reply.status(204).send();
    });
  };
