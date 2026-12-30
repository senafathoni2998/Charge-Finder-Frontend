import type { Directions } from "../../../api/directions";
import { advance, begin, trackOf, type Drive, type Fix, type Said } from "../guidance";
import recorded from "./monas-blok-m.json";

/** The way from Monas to Blok M as the server answered it: 10.8 km, 14 steps. */
export const DIRECTIONS = recorded as unknown as Directions;
export const TRACK = trackOf(DIRECTIONS);

const M_PER_DEGREE = 111_195;

/** Noise that is the same in every run, between -1 and 1. */
export const noise = (seed: number) => {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return (state / 2147483648) * 2 - 1;
  };
};

/** The place that many metres along the way, moved sideways by `aside` metres. */
export const placeAt = (metres: number, aside = 0, track = TRACK) => {
  const { points, metres: along } = track;
  const after = along.findIndex((value) => value > metres);
  const i = after < 0 ? points.length - 2 : Math.max(0, after - 1);
  const [a, b] = [points[i], points[i + 1]];
  const length = along[i + 1] - along[i] || 1;
  const part = Math.min(1, Math.max(0, (metres - along[i]) / length));
  const shrink = Math.cos((a[0] * Math.PI) / 180);
  const [north, east] = [b[0] - a[0], (b[1] - a[1]) * shrink];
  const size = Math.hypot(north, east) || 1;
  return {
    lat: a[0] + (b[0] - a[0]) * part - ((east / size) * aside) / M_PER_DEGREE,
    lng:
      a[1] + (b[1] - a[1]) * part + ((north / size) * aside) / M_PER_DEGREE / shrink,
    heading: ((Math.atan2(east, north) * 180) / Math.PI + 360) % 360,
  };
};

export const START = 1_000_000;

export const fixAt = (
  seconds: number,
  metres: number,
  { aside = 0, speed = 10, accuracy = 10, ...rest }: Partial<Fix> & { aside?: number } = {},
): Fix => ({
  ...placeAt(metres, aside),
  accuracy,
  speed,
  at: START + seconds * 1000,
  ...rest,
});

export type Trip = {
  drive: Drive;
  said: { kind: Said["kind"]; turn: number; metres: number; second: number }[];
  lostAt: number[];
};

/** Feeds a drive with one position after the other, and keeps what it wants said. */
export const follow = (fixes: Fix[], drive = begin(), track = TRACK): Trip => {
  const trip: Trip = { drive, said: [], lostAt: [] };
  for (const fix of fixes) {
    const { drive: next, say, lost } = advance(track, trip.drive, fix);
    trip.drive = next;
    const second = (fix.at - START) / 1000;
    if (say) {
      trip.said.push({ kind: say.kind, turn: say.turn, metres: Math.round(say.metres), second });
    }
    if (lost) trip.lostAt.push(second);
  }
  return trip;
};

/** Every second a position, from one place along the way to another. */
export const cruise = (
  from: number,
  to: number,
  { speed = 10, wobble = 0, seed = 1, since = 0 } = {},
): Fix[] => {
  const next = noise(seed);
  const count = Math.floor((to - from) / speed);
  return Array.from({ length: count + 1 }, (_, i) =>
    fixAt(since + i, from + i * speed + next() * wobble, { speed, aside: next() * wobble }),
  );
};
