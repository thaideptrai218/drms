import type { Coordinates, RouteLeg } from '@drms/shared';

export interface OrderedLegs {
  /** Positions in the list that was sent. */
  sequence: number[];
  /** From the start through every point to the end: one more than there are points. */
  legs: RouteLeg[];
}

/** What a road service has to offer. Gets coordinates only, never who lives there. */
export interface RoutingProvider {
  /** The fastest order of `points` between `start` and `end`. At most `MAX_POINTS`. */
  order(start: Coordinates, points: Coordinates[], end: Coordinates): Promise<OrderedLegs>;
  /** Drives along `path` as it is. At most `MAX_POINTS` between the first and the last. */
  measure(path: Coordinates[]): Promise<RouteLeg[]>;
}

/** Points between start and end that one request may have. */
export const MAX_POINTS = 25;

/** There is no road to one of the points. */
export class NoRouteError extends Error {}
