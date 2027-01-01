import { afterEach, expect, it, vi } from 'vitest';
import { waitForServer } from '../lib/wait-for-server.ts';

const ok = () => Response.json({ status: 'ok' });
const fast = { slowAfterMs: 20, retryEveryMs: 5, giveUpAfterMs: 200 };
const run = (onSlow = vi.fn(), signal = new AbortController().signal) =>
  waitForServer('/api/health', { ...fast, signal, onSlow });

afterEach(() => vi.unstubAllGlobals());

it('says nothing when the server answers at once', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => ok()));
  const onSlow = vi.fn();
  expect(await run(onSlow)).toBe(true);
  expect(onSlow).not.toHaveBeenCalled();
});

it('explains the wait, then recovers once the server is awake', async () => {
  const awakeAt = Date.now() + 60;
  vi.stubGlobal('fetch', vi.fn(async () => (Date.now() < awakeAt ? new Response('', { status: 502 }) : ok())));
  const onSlow = vi.fn();
  expect(await run(onSlow)).toBe(true);
  expect(onSlow).toHaveBeenCalledOnce();
});

it('does not accept a web page in place of the API', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('<html></html>')));
  expect(await run()).toBe(false);
});

it('stops when the screen is left', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 502 })));
  const abort = new AbortController();
  setTimeout(() => abort.abort(), 20);
  const started = Date.now();
  expect(await run(vi.fn(), abort.signal)).toBe(false);
  expect(Date.now() - started).toBeLessThan(150);
});
