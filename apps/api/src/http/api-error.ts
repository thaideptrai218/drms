import { API_ERROR_STATUS, type ApiErrorBody, type ApiErrorCode } from '@drms/shared';
import type { FastifyInstance } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';

/** Throw this for any failure the user should understand. `message` is shown as is. */
export class ApiError extends Error {
  constructor(
    readonly code: ApiErrorCode,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

const body = (code: ApiErrorCode, message: string): ApiErrorBody => ({ error: { code, message } });

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (hasZodFastifySchemaValidationErrors(error)) {
    return new ApiError('VALIDATION_FAILED', 'Dữ liệu gửi lên chưa đúng. Kiểm tra lại rồi thử lại.');
  }
  const status = (error as { statusCode?: number } | null)?.statusCode;
  if (status === 429) return new ApiError('TOO_MANY_REQUESTS', 'Thao tác quá nhanh. Chờ một chút rồi thử lại.');
  if (status && status >= 400 && status < 500) {
    return new ApiError('VALIDATION_FAILED', 'Yêu cầu không hợp lệ. Tải lại trang rồi thử lại.');
  }
  return new ApiError('INTERNAL', 'Máy chủ gặp lỗi. Thử lại sau ít phút.', { cause: error });
}

export function registerErrorHandling(app: FastifyInstance) {
  app.setErrorHandler((error, request, reply) => {
    const known = toApiError(error);
    const status = API_ERROR_STATUS[known.code];
    if (status >= 500) request.log.error({ err: known.cause ?? known, code: known.code }, 'request failed');
    return reply.status(status).send(body(known.code, known.message));
  });
  app.setNotFoundHandler((_request, reply) =>
    reply.status(404).send(body('NOT_FOUND', 'Không tìm thấy nội dung này.')),
  );
}
