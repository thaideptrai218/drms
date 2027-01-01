import { changePasswordSchema, signInSchema, userSchema } from '@drms/shared';
import { isAPIError } from 'better-auth/api';
import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { actorOf, copyCookies, EVERYONE } from '../auth/access-control.ts';
import { AttemptLimiter } from '../auth/attempt-limiter.ts';
import type { Auth } from '../auth/auth.ts';
import { withActor } from '../auth/with-actor.ts';
import type { Db } from '../db/client.ts';
import { writeAudit } from '../db/write-audit.ts';
import { ApiError } from '../http/api-error.ts';

const MINUTE = 60_000;
const MAX_PARALLEL_SIGN_INS = 12;

/** Runs a Better Auth call; a refusal becomes `refused`, anything unexpected stays a server error. */
async function explainRefusal<T>(refused: ApiError, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!isAPIError(error) || error.statusCode >= 500) throw error;
    if (error.body?.code === 'ACCOUNT_LOCKED') {
      throw new ApiError('FORBIDDEN', 'Tài khoản đã bị khóa. Liên hệ quản trị.');
    }
    throw refused;
  }
}

export const authRoutes =
  (db: Db, auth: Auth): FastifyPluginAsyncZod =>
  async (app) => {
    const perAccount = new AttemptLimiter(10, 5 * MINUTE);
    // Checking a password costs time and memory on purpose; a flood must not use up the small server.
    let checking = 0;
    const meSchema = userSchema.omit({ active: true, version: true });

    app.post(
      '/auth/sign-in',
      { config: { access: 'public' }, schema: { body: signInSchema, response: { 204: z.null() } } },
      async (request, reply) => {
        const { username } = request.body;
        perAccount.hit(username);
        if (checking >= MAX_PARALLEL_SIGN_INS) {
          throw new ApiError('TOO_MANY_REQUESTS', 'Máy chủ đang bận. Chờ vài giây rồi thử lại.');
        }
        checking += 1;
        const { headers } = await explainRefusal(
          new ApiError('AUTH_REQUIRED', 'Sai tên đăng nhập hoặc mật khẩu.'),
          () => auth.api.signInUsername({ body: request.body, returnHeaders: true }),
        ).finally(() => {
          checking -= 1;
        });
        perAccount.clear(username);
        copyCookies(headers, reply);
        return reply.status(204).send(null);
      },
    );

    // Public, so that leaving always works, even with a session that has already ended.
    app.post(
      '/auth/sign-out',
      { config: { access: 'public' }, schema: { response: { 204: z.null() } } },
      async (request, reply) => {
        const { headers } = await auth.api.signOut({ headers: fromNodeHeaders(request.headers), returnHeaders: true });
        copyCookies(headers, reply);
        return reply.status(204).send(null);
      },
    );

    app.get('/auth/me', { config: { access: EVERYONE }, schema: { response: { 200: meSchema } } }, async (request) =>
      actorOf(request),
    );

    app.post(
      '/auth/change-password',
      { config: { access: EVERYONE }, schema: { body: changePasswordSchema, response: { 204: z.null() } } },
      async (request, reply) => {
        const actor = actorOf(request);
        const key = `change:${actor.id}`;
        perAccount.hit(key);
        // Other devices are signed out; this one gets a new session.
        const { headers } = await explainRefusal(
          new ApiError('VALIDATION_FAILED', 'Mật khẩu đang dùng chưa đúng.'),
          () =>
            auth.api.changePassword({
              body: { ...request.body, revokeOtherSessions: true },
              headers: fromNodeHeaders(request.headers),
              returnHeaders: true,
            }),
        );
        perAccount.clear(key);
        // Replaces a refreshed cookie of the old session that may already be queued.
        reply.removeHeader('set-cookie');
        copyCookies(headers, reply);
        await withActor(db, actor, (tx) =>
          writeAudit(tx, actor, { action: 'change-password', entityType: 'user', entityId: actor.id }),
        ).catch((error: unknown) => {
          // The password has already changed; reporting a failure would make the person retry the old one.
          request.log.error({ err: error }, 'password change was not audited');
        });
        return reply.status(204).send(null);
      },
    );
  };
