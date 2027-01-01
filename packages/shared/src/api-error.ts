import { z } from 'zod';

/** Every error code the API may return, with its HTTP status. */
export const API_ERROR_STATUS = {
  VALIDATION_FAILED: 400,
  INVALID_COORDINATE: 422,
  QR_UNRESOLVED: 422,
  ROUTE_UNREACHABLE: 422,
  AUTH_REQUIRED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  DUPLICATE: 409,
  DUPLICATE_ORDER: 409,
  VERSION_CONFLICT: 409,
  INVALID_TRANSITION: 409,
  PROVIDER_QUOTA: 429,
  TOO_MANY_REQUESTS: 429,
  PROVIDER_UNAVAILABLE: 503,
  DATABASE_UNAVAILABLE: 503,
  INTERNAL: 500,
} as const;

export type ApiErrorCode = keyof typeof API_ERROR_STATUS;

/** `message` is Vietnamese and safe to show to the user. */
export const apiErrorSchema = z.object({
  error: z.object({
    code: z.enum(Object.keys(API_ERROR_STATUS) as [ApiErrorCode, ...ApiErrorCode[]]),
    message: z.string(),
  }),
});

export type ApiErrorBody = z.infer<typeof apiErrorSchema>;
