import { afterEach, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { apiGet, apiSend } from '../lib/api-client.ts';

const answer = (body: string, status = 200) => vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status })));
const schema = z.object({ id: z.number() });
afterEach(() => vi.unstubAllGlobals());

it('returns a checked answer', async () => {
  answer('{"id":1}');
  expect(await apiGet('/x', schema)).toEqual({ id: 1 });
});

it('passes on the message written by the API', async () => {
  answer(JSON.stringify({ error: { code: 'FORBIDDEN', message: 'Không được.' } }), 403);
  await expect(apiSend('POST', '/x', {})).rejects.toMatchObject({ code: 'FORBIDDEN', message: 'Không được.' });
});

it('treats a proxy page and a lost network as unreachable', async () => {
  answer('<html>502</html>', 502);
  await expect(apiGet('/x', schema)).rejects.toMatchObject({ code: 'OFFLINE' });
  vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('failed'))));
  await expect(apiGet('/x', schema)).rejects.toMatchObject({ code: 'OFFLINE' });
});

it('refuses an answer of an unexpected shape', async () => {
  answer('{"id":"1"}');
  await expect(apiGet('/x', schema)).rejects.toMatchObject({ code: 'INTERNAL' });
});
