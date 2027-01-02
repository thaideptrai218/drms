import { type Coordinates, decodeLine, encodeLine } from '@drms/shared';
import { describe, expect, it, vi } from 'vitest';
import { NoRouteError } from '../src/routing/routing-provider.ts';
import { createVietmapRoutes } from '../src/routing/vietmap-routes-provider.ts';

const at = (n: number): Coordinates => ({ lat: 20 + n / 10, lng: 105 });

/** An answer along `path`: two steps for every drive, then the arrival. `order` is what the service calls it. */
function driven(path: Coordinates[], order?: number[]) {
  const line = path.flatMap((place, i) => (i ? [{ lat: place.lat - 0.01, lng: 105.01 }, place] : [place]));
  const instructions = path.slice(1).flatMap((_, i) => [
    { sign: 0, distance: 600, time: 60_000, interval: [i * 2, i * 2 + 1] },
    { sign: 2, distance: 400, time: 60_000, interval: [i * 2 + 1, i * 2 + 2] },
    { sign: i === path.length - 2 ? 4 : 5, distance: 0, time: 0, interval: [i * 2 + 2, i * 2 + 2] },
  ]);
  return { code: 'OK', paths: [{ points: encodeLine(line), instructions, ...(order && { points_order: order }) }] };
}

function vietmap(...answers: (object | number | 'silent')[]) {
  const send = vi.fn<typeof fetch>(async () => {
    const answer = answers.shift() ?? {};
    if (answer === 'silent') throw new DOMException('', 'TimeoutError');
    return typeof answer === 'number' ? new Response('Your request is limited secret-key', { status: answer }) : Response.json(answer);
  });
  const spend = vi.fn<(transactions: number) => Promise<void>>(async () => undefined);
  const onProblem = vi.fn();
  const asked = (i = 0) => new URL(String(send.mock.calls[i]![0]));
  return { provider: createVietmapRoutes({ key: 'secret-key', spend, onProblem, fetch: send }), send, spend, onProblem, asked };
}

describe('createVietmapRoutes', () => {
  it('orders a round trip and gives every drive its own length, time and line', async () => {
    const path = [at(0), at(2), at(1), at(0)];
    const { provider, asked, spend } = vietmap(driven(path, [0, 2, 1, 0]));
    const { sequence, legs } = await provider.order(at(0), [at(1), at(2)], at(0));
    expect(sequence).toEqual([1, 0]);
    expect(legs.map(({ km, minutes }) => ({ km, minutes }))).toEqual(Array(3).fill({ km: 1, minutes: 2 }));
    legs.forEach(({ line }, i) => expect([decodeLine(line)[0], decodeLine(line).at(-1)]).toEqual([path[i], path[i + 1]]));
    expect(asked().pathname).toBe('/api/tsp/v4');
    expect(asked().searchParams.getAll('point')).toEqual(['20,105', '20.1,105', '20.2,105']);
    expect(Object.fromEntries(asked().searchParams)).toMatchObject({ vehicle: 'truck', roundtrip: 'true', sources: 'first' });
    expect(spend).toHaveBeenCalledWith(3);
  });

  it('keeps both ends when the trip does not return to its start', async () => {
    const { provider, asked } = vietmap(driven([at(5), at(1), at(2), at(0)], [0, 1, 2, 3]));
    expect((await provider.order(at(5), [at(1), at(2)], at(0))).sequence).toEqual([0, 1]);
    expect(Object.fromEntries(asked().searchParams)).toMatchObject({ roundtrip: 'false', sources: 'first', destinations: 'last' });
    expect(asked().searchParams.getAll('point')).toHaveLength(4);
  });

  it('measures an order as it is, a repeated place included, at the lower price', async () => {
    const path = [at(0), at(1), at(1), at(0)];
    const { provider, asked, spend } = vietmap(driven(path));
    expect(await provider.measure(path)).toHaveLength(3);
    expect(asked().pathname).toBe('/api/route/v4');
    expect(spend).toHaveBeenCalledWith(1);
  });

  it('refuses an answer that loses or repeats a stop, or a drive', async () => {
    const path = [at(0), at(1), at(2), at(0)];
    for (const order of [[0, 1, 1, 0], [0, 1, 0], [1, 0, 2, 1], [0, 1, 3, 0], undefined]) {
      await expect(vietmap(driven(path, order)).provider.order(at(0), [at(1), at(2)], at(0))).rejects.toMatchObject({ code: 'PROVIDER_UNAVAILABLE' });
    }
    await expect(vietmap(driven(path.slice(1))).provider.measure(path)).rejects.toMatchObject({ code: 'PROVIDER_UNAVAILABLE' });
  });

  it.each([
    { code: 'ZERO_RESULTS' },
    { code: 'POINT_IN_RESTRICTED_ZONE', messages: 'nằm trong vùng cấm' },
    { code: 'ERROR_UNKNOWN', messages: 'Cannot find point 1: 18.5, 108' },
    { code: 'ERROR_UNKNOWN', messages: ['No valid trip visiting all locations was found.'] },
  ])('says that there is no road for $code $messages', async (answer) => {
    await expect(vietmap(answer).provider.measure([at(0), at(1)])).rejects.toBeInstanceOf(NoRouteError);
  });

  it('drives in pieces when a lorry is refused the whole way', async () => {
    const path = [at(0), at(1), at(2), at(3)];
    const refused = { code: 'ERROR_UNKNOWN', messages: 'Connection between locations not found' };
    const { provider, send } = vietmap(refused, driven(path.slice(0, 3)), driven(path.slice(2)));
    expect(await provider.measure(path)).toHaveLength(3);
    expect(send).toHaveBeenCalledTimes(3);
    await expect(vietmap(refused).provider.measure(path.slice(0, 2))).rejects.toBeInstanceOf(NoRouteError);
    await expect(vietmap(refused).provider.order(at(0), [at(1), at(2)], at(0))).rejects.toMatchObject({ code: 'PROVIDER_UNAVAILABLE' });
  });

  it.each([429, 503, 'silent'] as const)('tries once more after %s and counts both', async (answer) => {
    const { provider, spend } = vietmap(answer, driven([at(0), at(1)]));
    await expect(provider.measure([at(0), at(1)])).resolves.toHaveLength(1);
    expect(spend).toHaveBeenCalledTimes(2);
    const down = vietmap(answer, answer, driven([at(0), at(1)]));
    await expect(down.provider.measure([at(0), at(1)])).rejects.toMatchObject({ code: 'PROVIDER_UNAVAILABLE' });
    expect(down.send).toHaveBeenCalledTimes(2);
  });

  it.each([
    [401, 'PROVIDER_UNAVAILABLE'],
    [423, 'PROVIDER_QUOTA'],
    [{ code: 'OVER_DAILY_LIMIT' }, 'PROVIDER_QUOTA'],
    [{ code: 'ERROR_UNKNOWN', messages: 'secret-key 20.1,105' }, 'PROVIDER_UNAVAILABLE'],
  ] as const)('does not repeat after %j, and reports neither the key nor a place', async (answer, code) => {
    const { provider, send, onProblem } = vietmap(answer);
    await expect(provider.measure([at(0), at(1)])).rejects.toMatchObject({ code });
    expect(send).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(onProblem.mock.calls)).not.toMatch(/secret-key|20\.1/);
  });

  it('sends nothing once the allowance is used up', async () => {
    const { provider, send, spend } = vietmap();
    spend.mockRejectedValueOnce(Object.assign(new Error(), { code: 'PROVIDER_QUOTA' }));
    await expect(provider.measure([at(0), at(1)])).rejects.toBeTruthy();
    expect(send).not.toHaveBeenCalled();
  });
});
