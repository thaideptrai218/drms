import type { AddInvoicesResult, CatalogInvoice, ScanCatalog } from '@drms/shared';

type Place = CatalogInvoice['trip'];

/** One invoice going from where it was seen to where somebody put it. */
export interface Move {
  id: string;
  code: string;
  /** Null when it was waiting. */
  from: Place;
  /** Null to let it wait again. */
  to: Place;
}

interface QueuedMove extends Move {
  key: number;
  /** The trip on screen when it was made; what goes wrong is told there. */
  at: string;
  /** When the server confirmed it. Kept a while, for lists that were read before that. */
  doneAt?: number;
}

export interface MovesState {
  moves: QueuedMove[];
  /** What the server refused, until somebody has read it. */
  problems: { at: string; text: string }[];
}

interface MovesOptions {
  /** Puts invoices into a trip, or lets them wait again. */
  send: (target: { to: string } | { outOf: string }, items: { id: string; from: string | null }[]) => Promise<AddInvoicesResult>;
  /** What the server said when trying again will not help; null when it may. */
  refusal: (error: unknown) => string | null;
  save: (state: MovesState) => void;
  now?: () => number;
}

const BATCH = 200;
const REMEMBER_MS = 12 * 60 * 60 * 1_000;

/**
 * Everything one person moved in and out of trips, sent in the order it was done. One list for all
 * trips and all screens, so that an undo can never overtake the thing it undoes.
 */
export class TripMoves {
  #state: MovesState = { moves: [], problems: [] };
  #sending = false;
  #restored = false;
  #listeners = new Set<() => void>();
  readonly #options: MovesOptions;

  constructor(options: MovesOptions) {
    this.#options = options;
  }

  #now() {
    return this.#options.now?.() ?? Date.now();
  }

  #set(state: MovesState) {
    this.#state = state;
    this.#options.save(state);
    for (const listener of this.#listeners) listener();
  }

  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  };
  read = () => this.#state;

  /** Continues with what an earlier visit left behind. */
  restore(saved: MovesState | undefined) {
    if (this.#restored || !saved?.moves) return;
    this.#restored = true;
    const since = this.#now() - REMEMBER_MS;
    const old = saved.moves.filter(({ doneAt }) => !doneAt || doneAt > since);
    const next = Math.max(0, ...old.map(({ key }) => key)) + 1;
    const fresh = this.#state.moves.map((move, i) => ({ ...move, key: next + i }));
    this.#set({ moves: [...old, ...fresh], problems: [...saved.problems, ...this.#state.problems] });
  }

  add(at: string, moves: readonly Move[]) {
    const ids = new Set(moves.map(({ id }) => id));
    // Only the last word on an invoice matters, and every move is safe to repeat. What is being
    // sent right now stays, because the server may already have done it.
    const kept = this.#state.moves.filter(({ id, doneAt, key }) => doneAt || this.#inFlight.has(key) || !ids.has(id));
    const next = Math.max(0, ...this.#state.moves.map(({ key }) => key)) + 1;
    this.#set({ ...this.#state, moves: [...kept, ...moves.map((move, i) => ({ ...move, at, key: next + i }))] });
    return this.flush();
  }

  dismiss(at: string) {
    this.#set({ ...this.#state, problems: this.#state.problems.filter((problem) => problem.at !== at) });
  }

  #inFlight = new Set<number>();

  /** Sends what waits. Stops at the first thing that has to be tried again later. */
  async flush() {
    if (this.#sending) return;
    this.#sending = true;
    try {
      for (let batch = this.#nextBatch(); batch.length; batch = this.#nextBatch()) {
        this.#inFlight = new Set(batch.map(({ key }) => key));
        const { to, from, at } = batch[0]!;
        const target = to ? { to: to.id } : { outOf: from!.id };
        try {
          const { refused } = await this.#options.send(target, batch.map((move) => ({ id: move.id, from: move.from?.id ?? null })));
          this.#finish(refused.map(({ id, code, message }) => ({ id, text: `${code}: ${message}` })), at);
        } catch (error) {
          const message = this.#options.refusal(error);
          if (message === null) return;
          this.#finish(batch.map(({ id }, i) => ({ id, text: i ? '' : message })), at);
        }
      }
    } finally {
      this.#inFlight = new Set();
      this.#sending = false;
    }
  }

  #nextBatch() {
    const waiting = this.#state.moves.filter(({ doneAt }) => !doneAt);
    const first = waiting[0];
    if (!first) return [];
    const alike = (move: QueuedMove) => move.at === first.at && move.to?.id === first.to?.id && (first.to !== null || move.from?.id === first.from?.id);
    const end = waiting.findIndex((move) => !alike(move));
    return waiting.slice(0, Math.min(end < 0 ? waiting.length : end, BATCH));
  }

  #finish(refused: { id: string; text: string }[], at: string) {
    const lost = new Set(refused.map(({ id }) => id));
    const doneAt = this.#now();
    const sent = this.#inFlight;
    this.#inFlight = new Set();
    this.#set({
      moves: this.#state.moves.flatMap((move) => (!sent.has(move.key) ? [move] : lost.has(move.id) ? [] : [{ ...move, doneAt }])),
      problems: [...this.#state.problems, ...refused.filter(({ text }) => text).map(({ text }) => ({ at, text }))],
    });
  }
}

/** The catalog as it looks with moves the server did not know about when it was read. */
export function applyMoves(catalog: ScanCatalog, readAt: number, { moves }: MovesState): ScanCatalog {
  const places = new Map(moves.filter(({ doneAt }) => !doneAt || doneAt >= readAt).map(({ id, to }) => [id, to]));
  if (!places.size) return catalog;
  return {
    ...catalog,
    invoices: catalog.invoices.map((invoice) => {
      const trip = places.get(invoice.id);
      return trip === undefined ? invoice : { ...invoice, trip, status: trip ? ('in_trip' as const) : ('waiting' as const) };
    }),
  };
}
