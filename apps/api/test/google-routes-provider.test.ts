import { describe, expect, it, vi } from 'vitest';
import { createGoogleRoutes } from '../src/routing/google-routes-provider.ts';
import { NoRouteError } from '../src/routing/routing-provider.ts';

const at = (n: number) => ({ lat: 20 + n / 10, lng: 105 });
const leg = (km: number) => ({ distanceMeters: km * 1_000, duration: `${km * 120}s`, polyline: { encodedPolyline: 'abc' } });

function google(...answers: (object | number | 'silent')[]) {
  const send = vi.fn<typeof fetch>(async () => {
    const answer = answers.shift() ?? {};
    if (answer === 'silent') throw new DOMException('', 'TimeoutError');
    return typeof answer === 'number' ? Response.json({ error: { status: 'SOMETHING', message: 'secret-key' } }, { status: answer }) : Response.json(answer);
  });
  const spend = vi.fn(async () => undefined);
  const onProblem = vi.fn();
  return { provider: createGoogleRoutes({ key: 'secret-key', spend, onProblem, fetch: send }), send, spend, onProblem };
}

describe('createGoogleRoutes', () => {
  it('sends coordinates only and asks for the cheapest fields', async () => {
    const { provider, send } = google({ routes: [{ optimizedIntermediateWaypointIndex: [1, 0], legs: [leg(1), leg(2), leg(3)] }] });
    const { sequence, legs } = await provider.order(at(0), [at(1), at(2)], at(0));
    expect(sequence).toEqual([1, 0]);
    expect(legs[1]).toEqual({ km: 2, minutes: 4, line: 'abc' });
    const [, options] = send.mock.calls[0]!;
    expect(JSON.parse(String(options!.body))).toEqual({
      origin: { location: { latLng: { latitude: 20, longitude: 105 } } },
      destination: { location: { latLng: { latitude: 20, longitude: 105 } } },
      intermediates: [{ location: { latLng: { latitude: 20.1, longitude: 105 } } }, { location: { latLng: { latitude: 20.2, longitude: 105 } } }],
      travelMode: 'DRIVE',
      routingPreference: 'TRAFFIC_UNAWARE',
      polylineQuality: 'OVERVIEW',
      optimizeWaypointOrder: true,
    });
    expect((options!.headers as Record<string, string>)['x-goog-fieldmask']).not.toContain('*');
  });

  it('reads the zeros that Google leaves out', async () => {
    const { provider } = google({ routes: [{ legs: [{}, leg(1)] }] });
    expect(await provider.measure([at(0), at(0), at(1)])).toEqual([{ km: 0, minutes: 0, line: '' }, { km: 1, minutes: 2, line: 'abc' }]);
  });

  it('refuses an order that loses or repeats a stop', async () => {
    for (const optimizedIntermediateWaypointIndex of [[0, 0], [0], [-1], [0, 2]]) {
      const { provider } = google({ routes: [{ optimizedIntermediateWaypointIndex, legs: [leg(1), leg(1), leg(1)] }] });
      await expect(provider.order(at(0), [at(1), at(2)], at(0))).rejects.toMatchObject({ code: 'PROVIDER_UNAVAILABLE' });
    }
  });

  it('says that there is no road when Google finds none', async () => {
    await expect(google({}).provider.measure([at(0), at(1)])).rejects.toBeInstanceOf(NoRouteError);
  });

  it.each([429, 503, 'silent'] as const)('tries once more after %s and counts both', async (answer) => {
    const { provider, spend } = google(answer, { routes: [{ legs: [leg(1)] }] });
    await expect(provider.measure([at(0), at(1)])).resolves.toHaveLength(1);
    expect(spend).toHaveBeenCalledTimes(2);
    const down = google(answer, answer, { routes: [] });
    await expect(down.provider.measure([at(0), at(1)])).rejects.toMatchObject({ code: 'PROVIDER_UNAVAILABLE' });
    expect(down.send).toHaveBeenCalledTimes(2);
  });

  it.each([400, 403])('does not repeat a request refused with %i, and never reports the key', async (status) => {
    const { provider, send, onProblem } = google(status);
    await expect(provider.measure([at(0), at(1)])).rejects.toMatchObject({ code: 'PROVIDER_UNAVAILABLE' });
    expect(send).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(onProblem.mock.calls)).not.toContain('secret-key');
  });

  it('sends nothing once the allowance is used up', async () => {
    const { provider, send, spend } = google();
    spend.mockRejectedValueOnce(Object.assign(new Error(), { code: 'PROVIDER_QUOTA' }));
    await expect(provider.measure([at(0), at(1)])).rejects.toBeTruthy();
    expect(send).not.toHaveBeenCalled();
  });
});
