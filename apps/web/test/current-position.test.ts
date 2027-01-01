import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { currentPosition } from '../lib/current-position';

const at = (accuracy: number, latitude = 20.8245) => ({ coords: { latitude, longitude: 105.3391, accuracy } });
const geolocation = { watchPosition: vi.fn(), getCurrentPosition: vi.fn(), clearWatch: vi.fn() };
const use = (userAgent: string) => vi.stubGlobal('navigator', { geolocation, userAgent });
/** Later, as browsers do; the first argument is a position or an error. */
const answers = (...list: object[]) => (ok: (value: object) => void, fail: (value: object) => void) => {
  list.forEach((answer, n) => setTimeout(() => ('code' in answer ? fail : ok)(answer), (n + 1) * 1_000));
  return 7;
};
async function outcome() {
  const result = currentPosition().catch((error: Error) => error.message);
  await vi.runAllTimersAsync();
  return result;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  use('Mozilla/5.0 (Windows NT 10.0)');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('waits for a better reading than the first one, then stops following', async () => {
  geolocation.watchPosition.mockImplementation(answers(at(900, 21), at(12)));
  expect(await outcome()).toEqual({ text: '20.824500, 105.339100', accuracyM: 12 });
  expect(geolocation.clearWatch).toHaveBeenCalledWith(7);
});

it('takes the best reading when it never gets precise, also after a late failure', async () => {
  geolocation.watchPosition.mockImplementation(answers(at(180), at(400, 21), { code: 2 }));
  expect(await outcome()).toEqual({ text: '20.824500, 105.339100', accuracyM: 180 });
});

it.each([2, 3])('asks for a rough position when there is no GPS (code %i)', async (code) => {
  geolocation.watchPosition.mockImplementation(answers({ code }));
  geolocation.getCurrentPosition.mockImplementation(answers(at(65)));
  expect(await outcome()).toMatchObject({ accuracyM: 65 });
});

it('never offers a position that is kilometres off', async () => {
  geolocation.watchPosition.mockImplementation(answers(at(5_200)));
  expect(await outcome()).toContain('lệch 5 km');
});

it('says where to allow it on this device, without asking twice', async () => {
  geolocation.watchPosition.mockImplementation(answers({ code: 1 }));
  expect(await outcome()).toContain('Windows');
  use('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)');
  expect(await outcome()).toContain('Trang web Safari');
  expect(geolocation.getCurrentPosition).not.toHaveBeenCalled();
});

it('explains when nothing worked', async () => {
  geolocation.watchPosition.mockImplementation(answers({ code: 2 }));
  geolocation.getCurrentPosition.mockImplementation(answers({ code: 3 }));
  expect(await outcome()).toContain('chưa xác định được');
});
