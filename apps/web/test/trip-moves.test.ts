import type { ScanCatalog } from '@drms/shared';
import { describe, expect, it } from 'vitest';
import { applyMoves, type Move, type MovesState, TripMoves } from '../lib/trip-moves';

const trip = (id: string): Move['to'] => ({ id, name: id, holder: 'Dũng', status: 'draft', canTake: true });
const A = trip('a');
const B = trip('b');
const move = (id: string, from: Move['from'], to: Move['to']): Move => ({ id, code: id, from, to });

/** A server that remembers where each invoice is, behind a network that can be switched off. */
function setUp(start: Record<string, string | null> = {}) {
  const places: Record<string, string | null> = { ...start };
  const net = { on: true, hold: undefined as Promise<void> | undefined, calls: 0, refuse: '' };
  let clock = 1_000;
  let saved: MovesState | undefined;
  const create = () =>
    new TripMoves({
      send: async (target, items) => {
        net.calls += 1;
        if (!net.on) throw new Error('offline');
        await net.hold;
        if (net.refuse) throw new Error(net.refuse);
        const refused = [];
        for (const { id, from } of items) {
          if ('outOf' in target) {
            if (places[id] === target.outOf) places[id] = null;
          } else if ([null, undefined, from, target.to].includes(places[id])) places[id] = target.to;
          else refused.push({ id, code: id, message: 'Toàn vừa lấy.' });
        }
        return { added: [], refused };
      },
      refusal: (error) => ((error as Error).message === 'offline' ? null : (error as Error).message),
      save: (state) => void (saved = structuredClone(state)),
      now: () => (clock += 1),
    });
  return { places, net, create, saved: () => saved, queue: create() };
}
const waiting = (queue: TripMoves) => queue.read().moves.filter(({ doneAt }) => !doneAt).length;

describe('TripMoves', () => {
  it('keeps what was added without a network, also after the page was closed', async () => {
    const t = setUp();
    t.net.on = false;
    await t.queue.add('a', [move('HD1', null, A)]);
    expect(waiting(t.queue)).toBe(1);
    t.net.on = true;
    const later = t.create();
    later.restore(t.saved());
    await later.flush();
    expect(t.places).toEqual({ HD1: 'a' });
    expect(waiting(later)).toBe(0);
  });

  it('undoes without a network, even when the server got the first message after all', async () => {
    const t = setUp({ HD1: null });
    t.net.on = false;
    await t.queue.add('a', [move('HD1', null, A)]);
    await t.queue.add('a', [move('HD1', A, null)]);
    t.places.HD1 = 'a';
    t.net.on = true;
    await t.queue.flush();
    expect(t.places.HD1).toBeNull();
  });

  it('never lets an undo overtake what is being sent', async () => {
    const t = setUp({ HD1: null, HD2: null });
    let release = () => {};
    t.net.hold = new Promise((resolve) => (release = resolve));
    const first = t.queue.add('a', [move('HD1', null, A)]);
    void t.queue.add('a', [move('HD1', A, null)]);
    void t.queue.add('a', [move('HD2', null, A)]);
    release();
    await first;
    expect(t.places).toEqual({ HD1: null, HD2: 'a' });
    expect(waiting(t.queue)).toBe(0);
  });

  it('puts invoices of several trips back where each came from', async () => {
    const t = setUp({ HD1: 'a', HD2: 'b' });
    const C = trip('c');
    await t.queue.add('c', [move('HD1', A, C), move('HD2', B, C)]);
    expect(t.places).toEqual({ HD1: 'c', HD2: 'c' });
    await t.queue.add('c', [move('HD1', C, A), move('HD2', C, B)]);
    expect(t.places).toEqual({ HD1: 'a', HD2: 'b' });
  });

  it('keeps a refusal until it was read, and goes on with the rest', async () => {
    const t = setUp({ HD1: 'x', HD2: null });
    await t.queue.add('a', [move('HD1', null, A), move('HD2', null, A)]);
    expect(t.queue.read().problems).toEqual([{ at: 'a', text: 'HD1: Toàn vừa lấy.' }]);
    expect(t.places.HD2).toBe('a');
    t.queue.dismiss('a');
    expect(t.queue.read().problems).toEqual([]);

    t.net.refuse = 'Chuyến này đã hủy.';
    await t.queue.add('a', [move('HD3', null, A), move('HD4', null, A)]);
    expect(t.queue.read().problems).toEqual([{ at: 'a', text: 'Chuyến này đã hủy.' }]);
    expect(waiting(t.queue)).toBe(0);
  });
});

it('shows moves on top of a catalog that was read before them, and not on a newer one', async () => {
  const t = setUp({ HD1: null });
  await t.queue.add('a', [move('HD1', null, A)]);
  const doneAt = t.queue.read().moves[0]!.doneAt!;
  const catalog: ScanCatalog = { points: [], invoices: [{ id: 'HD1', code: 'HD1', status: 'waiting', date: '2027-01-02', pointId: 'p', trip: null, deliverOn: null, failed: null, postponed: 0 }] };
  expect(applyMoves(catalog, doneAt - 1, t.queue.read()).invoices[0]).toMatchObject({ status: 'in_trip', trip: { id: 'a' } });
  expect(applyMoves(catalog, doneAt + 1, t.queue.read()).invoices[0]).toMatchObject({ status: 'waiting', trip: null });
});
