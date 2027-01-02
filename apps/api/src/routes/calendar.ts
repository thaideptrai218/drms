import { calendarDayInputSchema, calendarDaySchema, vietnamDate } from '@drms/shared';
import { and, asc, eq, gte } from 'drizzle-orm';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { actorOf, ADMIN_ONLY, EVERYONE } from '../auth/access-control.ts';
import { withActor } from '../auth/with-actor.ts';
import type { Db } from '../db/client.ts';
import { calendarDays, regions } from '../db/schema/index.ts';
import { explainDuplicates } from '../db/unique-violation.ts';
import { writeAudit } from '../db/write-audit.ts';
import { ApiError } from '../http/api-error.ts';

/** Days off and extra days. The weekly rule belongs to each region. */
export const calendarRoutes =
  (db: Db): FastifyPluginAsyncZod =>
  async (app) => {
    app.get('/calendar', { config: { access: EVERYONE }, schema: { response: { 200: z.array(calendarDaySchema) } } }, async (request) => {
      const actor = actorOf(request);
      const coming = and(eq(calendarDays.orgId, actor.orgId), gte(calendarDays.date, vietnamDate(new Date())));
      return withActor(db, actor, (tx) => tx.select().from(calendarDays).where(coming).orderBy(asc(calendarDays.date)));
    });

    app.post('/calendar', { config: { access: ADMIN_ONLY }, schema: { body: calendarDayInputSchema, response: { 201: calendarDaySchema } } }, async (request, reply) => {
      const actor = actorOf(request);
      const { regionId, date, kind } = request.body;
      const day = await withActor(db, actor, async (tx) => {
        if (regionId && !(await tx.$count(regions, and(eq(regions.orgId, actor.orgId), eq(regions.id, regionId))))) {
          throw new ApiError('NOT_FOUND', 'Không tìm thấy khu vực này.');
        }
        const [row] = await explainDuplicates({ calendar_days_unique: 'Ngày này đã có trong lịch. Xóa mục cũ rồi thêm lại.' }, () =>
          tx.insert(calendarDays).values({ ...request.body, orgId: actor.orgId }).returning(),
        );
        await writeAudit(tx, actor, { action: 'create', entityType: 'calendar-day', entityId: row!.id, detail: { date, kind, regionId } });
        return row!;
      });
      return reply.status(201).send(day);
    });

    app.delete('/calendar/:id', { config: { access: ADMIN_ONLY }, schema: { params: z.object({ id: z.uuid() }) } }, async (request, reply) => {
      const actor = actorOf(request);
      await withActor(db, actor, async (tx) => {
        const [gone] = await tx.delete(calendarDays).where(and(eq(calendarDays.orgId, actor.orgId), eq(calendarDays.id, request.params.id))).returning();
        if (!gone) throw new ApiError('NOT_FOUND', 'Mục này đã được xóa.');
        const { date, kind, regionId } = gone;
        await writeAudit(tx, actor, { action: 'remove', entityType: 'calendar-day', entityId: gone.id, detail: { date, kind, regionId } });
      });
      return reply.status(204).send();
    });
  };
