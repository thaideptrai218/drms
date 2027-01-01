import type { FastifyRequest } from 'fastify';

/**
 * Query strings can hold phone numbers or addresses typed into a search box, and
 * headers hold the session cookie, so only the method and path are logged.
 * Database errors also carry the failing row in `detail` and the values in `params`.
 */
export function loggerOptions(level: string, stream?: NodeJS.WritableStream) {
  return {
    level,
    ...(stream && { stream }),
    redact: ['err.detail', 'err.params', 'err.query', 'err.cause.detail', 'err.cause.params', 'err.cause.query'],
    serializers: {
      req: (request: FastifyRequest) => ({ method: request.method, path: request.url.split('?')[0] }),
      err: (error: Error & { code?: string }) => ({
        type: error.name,
        code: error.code ?? (error.cause as { code?: string } | undefined)?.code,
        // Drizzle puts query parameters into the message after the first line.
        message: error.message.split('\n')[0]?.slice(0, 300) ?? '',
        stack: error.stack?.split('\n').filter((line) => line.trimStart().startsWith('at ')).join('\n') ?? '',
      }),
    },
  };
}
