/*
 * When a car that left the way may ask for another one. The servers that know the roads
 * are shared by everybody who uses the app, and one car can keep leaving its way.
 */

export type Rerouting = {
  askedAt: number;
  /** How many times in a row it had to ask, which makes it wait longer. */
  again: number;
  failures: number;
  /** Nobody answered, too often in a row. Only the driver can make it ask again. */
  gaveUp: boolean;
  /** Since when the car follows the way without leaving it. */
  followsSince: number | null;
};

const WAITS_MS = [30_000, 60_000, 120_000];
const FOLLOWED_MS = 60_000;
const MOST_FAILURES = 3;

/** Right after the way was found. */
export const newlyAsked = (now: number): Rerouting => ({
  askedAt: now,
  again: 0,
  failures: 0,
  gaveUp: false,
  followsSince: null,
});

export const whenToAsk = ({ askedAt, again }: Rerouting): number =>
  askedAt + WAITS_MS[Math.min(again, WAITS_MS.length - 1)];

export const mayAsk = (state: Rerouting, now: number): boolean =>
  !state.gaveUp && now >= whenToAsk(state);

export const asked = (state: Rerouting, now: number): Rerouting => ({
  ...state,
  askedAt: now,
  again: state.again + 1,
  followsSince: null,
});

/** Nobody could say. */
export const refused = (state: Rerouting): Rerouting => ({
  ...state,
  failures: state.failures + 1,
  gaveUp: state.failures + 1 >= MOST_FAILURES,
});

/** The car is on the way now, or away from it when `now` is null. */
export const follows = (state: Rerouting, now: number | null): Rerouting => {
  if (now === null) {
    return state.followsSince === null ? state : { ...state, followsSince: null };
  }
  const followsSince = state.followsSince ?? now;
  return {
    ...state,
    followsSince,
    failures: 0,
    gaveUp: false,
    again: now - followsSince >= FOLLOWED_MS ? 0 : state.again,
  };
};
