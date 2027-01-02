'use client';

import {
  type ComputedRoute,
  computedRouteSchema,
  type Coordinates,
  guessKm,
  guessMinutes,
  moveStop,
  sameOrder,
  sketchOrder,
  type TripDetail,
} from '@drms/shared';
import { useMemo, useRef, useState } from 'react';
import { ApiCallError, apiCall, errorMessage } from '@/lib/api-client';

export interface RouteStop {
  id: string;
  customerId: string;
  name: string;
  region: string;
  codes: string[];
  location: Coordinates;
}

interface Question {
  way?: 'best' | 'measure' | 'regions';
  order: string[];
  keepFirst?: number;
  keepLast?: boolean;
  compare?: boolean;
}

/** The stops of a trip, one for each place, in the order of its route. */
export function stopsOf({ items }: TripDetail): RouteStop[] {
  const stops = new Map<string, RouteStop>();
  for (const { pointId, customerId, name, region, code, location } of items) {
    const known = stops.get(pointId);
    if (known) known.codes.push(code);
    else if (location) stops.set(pointId, { id: pointId, customerId, name, region, codes: [code], location });
  }
  return [...stops.values()];
}

const keyOf = (order: readonly string[]) => order.join();
/** The road service is no help right now, but people can still decide themselves. */
const isAway = (error: unknown) => error instanceof ApiCallError && ['OFFLINE', 'PROVIDER_UNAVAILABLE', 'PROVIDER_QUOTA', 'INTERNAL'].includes(error.code);

/**
 * The order being worked on. The road service is asked only through `ask`; everything else, dragging
 * included, uses guesses, and an order that was priced once keeps its price.
 */
export function useRouteEditor(trip: TripDetail, depot: Coordinates, stops: readonly RouteStop[]) {
  const first = useMemo(() => stops.map(({ id }) => id), [stops]);
  const [order, setOrder] = useState(first);
  const [history, setHistory] = useState<string[][]>([]);
  const [prices, setPrices] = useState<Record<string, ComputedRoute>>({});
  const [lastPriced, setLastPriced] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const asking = useRef(false);

  const places = useMemo(() => new Map(stops.map(({ id, location }) => [id, location])), [stops]);
  const path = (ids: readonly string[]) => [depot, ...ids.map((id) => places.get(id)!), depot];
  const straight = (ids: readonly string[]) => guessKm(path(ids));
  // Once one order was priced, guesses for the others are scaled to these very roads.
  const known = lastPriced && prices[keyOf(lastPriced)];
  const bend = known && straight(lastPriced) > 0 ? known.km / straight(lastPriced) : 1;

  function figures(ids: readonly string[]) {
    const price = prices[keyOf(ids)];
    if (price) return { km: price.km, minutes: price.minutes, legs: price.legs, exact: true as const };
    const km = straight(ids) * bend;
    return { km, minutes: known ? (km / known.km) * known.minutes : guessMinutes(km), legs: null, exact: false as const };
  }

  function change(next: string[]) {
    if (sameOrder(next, order)) return;
    setHistory((old) => [...old, order]);
    setOrder(next);
    setProblem('');
  }

  /** Returns what the road service says, or null after telling why not. `away` is called when nobody answers. */
  async function ask({ way = 'best', keepFirst = 0, keepLast = false, compare = false, ...question }: Question, away?: () => string): Promise<ComputedRoute | null> {
    if (asking.current) return null;
    asking.current = true;
    setBusy(true);
    setProblem('');
    try {
      const body = { way, keepFirst, keepLast, compare, ...question };
      const answer = await apiCall(`/trips/${trip.id}/route/compute`, computedRouteSchema, { method: 'POST', body });
      setPrices((old) => ({ ...old, [keyOf(answer.order)]: answer }));
      setLastPriced(answer.order);
      return answer;
    } catch (error) {
      setProblem([errorMessage(error), isAway(error) && away?.()].filter(Boolean).join(' '));
      return null;
    } finally {
      asking.current = false;
      setBusy(false);
    }
  }

  /** Orders stops by straight lines: no network, no allowance, and good enough to leave with. */
  const sketch = (ids: readonly string[], from = depot) => sketchOrder(from, ids.map((id) => places.get(id)!), depot).map((i) => ids[i]!);

  /** The roads for an order that was priced, for the map. Same array as long as the price is the same. */
  const linesOf = useMemo(() => {
    const lines = new Map(Object.entries(prices).map(([key, { legs }]) => [key, legs.map(({ line }) => line)]));
    return (ids: readonly string[]) => lines.get(keyOf(ids)) ?? null;
  }, [prices]);

  return {
    order,
    linesOf,
    change,
    move: (from: number, to: number) => change(moveStop(order, from, to)),
    undo: () => {
      setOrder(history.at(-1)!);
      setHistory(history.slice(0, -1));
    },
    canUndo: history.length > 0,
    figures,
    price: prices[keyOf(order)],
    lastPriced: lastPriced ?? first,
    first,
    ask,
    sketch,
    places,
    busy,
    problem,
    setProblem,
  };
}
export type RouteEditorState = ReturnType<typeof useRouteEditor>;
