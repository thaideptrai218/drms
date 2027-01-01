import { type ApiErrorCode, apiErrorSchema } from '@drms/shared';
import type { z } from 'zod';

/** `OFFLINE` means no answer came from our API: no network, or the server is still starting. */
export class ApiCallError extends Error {
  constructor(
    readonly code: ApiErrorCode | 'OFFLINE',
    message: string,
  ) {
    super(message);
  }
}

const offline = () => new ApiCallError('OFFLINE', 'Chưa kết nối được máy chủ. Kiểm tra mạng rồi thử lại.');

interface CallOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  /** A Blob is sent as it is, anything else as JSON. */
  body?: unknown;
  signal?: AbortSignal;
}

const encode = (body: unknown) =>
  body instanceof Blob
    ? { headers: { 'content-type': body.type }, body }
    : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };

async function send(path: string, { method = 'GET', body, signal }: CallOptions) {
  let response: Response;
  let text: string;
  try {
    response = await fetch(`/api${path}`, {
      method,
      signal,
      cache: 'no-store',
      ...(body !== undefined && encode(body)),
    });
    text = await response.text();
  } catch {
    throw offline();
  }
  if (response.ok) return text;
  const known = apiErrorSchema.safeParse(parseJson(text));
  // A proxy in front of a sleeping API answers with its own error page.
  throw known.success ? new ApiCallError(known.data.error.code, known.data.error.message) : offline();
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Calls the API and checks the answer. `message` of a thrown error can be shown as is. */
export async function apiCall<T extends z.ZodType>(path: string, schema: T, options: CallOptions = {}): Promise<z.output<T>> {
  const parsed = schema.safeParse(parseJson(await send(path, options)));
  if (!parsed.success) throw new ApiCallError('INTERNAL', 'Ứng dụng đã có bản mới. Tải lại trang để dùng tiếp.');
  return parsed.data;
}

export const apiGet = <T extends z.ZodType>(path: string, schema: T, signal?: AbortSignal) => apiCall(path, schema, { signal });

export async function apiSend(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<void> {
  await send(path, { method, body });
}

export const errorMessage = (error: unknown) =>
  error instanceof ApiCallError ? error.message : 'Có lỗi trong ứng dụng. Tải lại trang rồi thử lại.';
