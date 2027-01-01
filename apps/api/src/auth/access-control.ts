import type { Role } from '@drms/shared';
import { roleSchema } from '@drms/shared';
import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { ApiError } from '../http/api-error.ts';
import type { Auth } from './auth.ts';
import type { Actor } from './with-actor.ts';

declare module 'fastify' {
  interface FastifyContextConfig {
    /** Who may call the route. Required: the server refuses to start with a route that lacks it. */
    access?: 'public' | readonly Role[];
  }
  interface FastifyRequest {
    actor: Actor | null;
  }
}

export const ADMIN_ONLY = ['admin'] as const;
export const STAFF = ['admin', 'warehouse'] as const;
export const EVERYONE = ['admin', 'warehouse', 'driver'] as const;

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** The signed-in person. Only for routes whose access is a list of roles. */
export function actorOf(request: FastifyRequest): Actor {
  if (!request.actor) throw new ApiError('AUTH_REQUIRED', 'Phiên đăng nhập đã hết. Đăng nhập lại.');
  return request.actor;
}

export function copyCookies(from: Headers, reply: FastifyReply) {
  for (const cookie of from.getSetCookie()) reply.header('set-cookie', cookie);
}

/** Reads the person from the database on every request, so a lock or a new role applies at once. */
async function loadActor(auth: Auth, request: FastifyRequest, reply: FastifyReply): Promise<Actor | null> {
  const { response, headers } = await auth.api
    .getSession({ headers: fromNodeHeaders(request.headers), returnHeaders: true })
    .catch((error: unknown) => {
      // A missing or expired session is an empty answer; only a lost database throws.
      throw new ApiError('DATABASE_UNAVAILABLE', 'Chưa kết nối được cơ sở dữ liệu. Thử lại sau ít phút.', { cause: error });
    });
  if (!response || response.user.disabledAt) return null;
  // Carries the extended expiry of a session that is in regular use.
  copyCookies(headers, reply);
  const { id, orgId, role, name, username } = response.user;
  return { id, orgId, role: roleSchema.parse(role), name, username: username ?? '' };
}

/** Call before registering any route. */
export function registerAccessControl(app: FastifyInstance, auth: Auth, webOrigins: readonly string[]) {
  app.decorateRequest('actor', null);

  app.addHook('onRoute', (route) => {
    if (!route.config?.access) throw new Error(`Route ${String(route.method)} ${route.url} does not declare "access".`);
  });

  app.addHook('onRequest', async (request, reply) => {
    if (request.is404) return;
    // Cookies travel with requests forged by other sites; the Origin header cannot be forged there.
    if (!SAFE_METHODS.has(request.method) && !webOrigins.includes(request.headers.origin ?? '')) {
      throw new ApiError('FORBIDDEN', 'Yêu cầu không đến từ trang web này. Tải lại trang rồi thử lại.');
    }
    const access = request.routeOptions.config.access;
    if (access === 'public') return;
    request.actor = await loadActor(auth, request, reply);
    const actor = actorOf(request);
    if (!access?.includes(actor.role)) throw new ApiError('FORBIDDEN', 'Bạn không có quyền làm việc này.');
  });
}
