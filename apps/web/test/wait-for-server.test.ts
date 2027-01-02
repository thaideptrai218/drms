import { afterEach, expect, it, vi } from 'vitest';
import { waitForServer } from '../lib/wait-for-server.ts';

const ok = () => Response.json({ status: 'ok' });
const fast = { slowAfterMs: 20, retryEveryMs: 5, giveUpAfterMs: 200 };
/** For what must not depend on how busy the computer is: far longer than any test takes. */
const NEVER = 60_000;
const run = (onSlow = vi.fn(), signal = new AbortController().signal, change = {}) =>
  waitForServer('/api/health', { ...fast, ...change, signal, onSlow });

afterEach(() => vi.unstubAllGlobals());

it('says nothing when the server answers at once', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => ok()));
  const onSlow = vi.fn();
  expect(await run(onSlow, undefined, { slowAfterMs: NEVER })).toBe(true);
  expect(onSlow).not.toHaveBeenCalled();
});

it('explains the wait, then recovers once the server is awake', async () => {
  const onSlow = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async () => (onSlow.mock.calls.length ? ok() : new Response('', { status: 502 }))));
  expect(await run(onSlow, undefined, { giveUpAfterMs: NEVER })).toBe(true);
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
  // Would run into the time limit of the test otherwise.
  expect(await run(vi.fn(), abort.signal, { giveUpAfterMs: NEVER })).toBe(false);
});
