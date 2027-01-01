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
  method?: 'GET' | 'POST' | 'PUT';
  body?: unknown;
  signal?: AbortSignal;
}

async function send(path: string, { method = 'GET', body, signal }: CallOptions) {
  let response: Response;
  let text: string;
  try {
    response = await fetch(`/api${path}`, {
      method,
      signal,
      cache: 'no-store',
      ...(body !== undefined && { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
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
export async function apiGet<T extends z.ZodType>(path: string, schema: T, signal?: AbortSignal): Promise<z.output<T>> {
  const parsed = schema.safeParse(parseJson(await send(path, { signal })));
  if (!parsed.success) throw new ApiCallError('INTERNAL', 'Ứng dụng đã có bản mới. Tải lại trang để dùng tiếp.');
  return parsed.data;
}

export async function apiSend(method: 'POST' | 'PUT', path: string, body?: unknown): Promise<void> {
  await send(path, { method, body });
}

export const errorMessage = (error: unknown) =>
  error instanceof ApiCallError ? error.message : 'Có lỗi trong ứng dụng. Tải lại trang rồi thử lại.';
