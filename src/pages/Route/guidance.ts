import type { Directions, Step } from "../../api/directions";
import { decodePolyline } from "../../utils/polyline";

/*
 * Follows a car along the way it was told, one position after the other: where on the way
 * it is, what has to be said now, and whether it left the way. Nothing in here knows about
 * the screen, the voice or the network.
 */

type LatLng = { lat: number; lng: number };

export type Turn = Step & {
  /** How far along the way it is. */
  metres: number;
};

export type Track = {
  points: [number, number][];
  /** How far along the way each of the points is. */
  metres: number[];
  total: number;
  /** The first one is where it starts, the last one is where it ends. */
  turns: Turn[];
  /** Where the driver wants to be. It can be next to the road that the way ends on. */
  to?: LatLng;
  /** Where the car was when somebody asked for this way. */
  from?: LatLng;
};

/** A position as the phone gives it. */
export type Fix = LatLng & {
  /** How many metres it can be off. */
  accuracy: number;
  /** In metres a second, and in degrees from the north. Null when the phone cannot say. */
  speed: number | null;
  heading: number | null;
  /** In milliseconds. */
  at: number;
};

export type Drive = {
  /** How far along the way the car is. */
  metres: number;
  /** How far it is from the way. */
  off: number;
  /** Whether it has been on the way at all. Before that it cannot leave it. */
  joined: boolean;
  /** The turn that comes next. */
  next: number;
  arrived: boolean;
  speed: number;
  heading: number | null;
  /** The same going by where it was before, for a phone that is wrong about it. */
  measured: number | null;
  /** The last position that counted, and the last one on the way. */
  at: number | null;
  onTrackAt: number | null;
  last: LatLng | null;
  /** Where the car was when its direction was last measured. */
  anchor: LatLng | null;
  /** Since when it is somewhere else, and how many positions said so while it drove. */
  away: { since: number; seen: number } | null;
  /** Since when it goes back along the way, and from where. */
  back: { since: number; from: number } | null;
  /** The closest it came to the way before it was on it. */
  nearest: number;
  /** The last turn that each kind of sentence was for. */
  said: { early: number; now: number; after: number };
};

export type Said = {
  kind: "early" | "now" | "after" | "arrived";
  turn: number;
  /** How far away the turn is. */
  metres: number;
};

const M_PER_DEGREE = 111_195;
const RAD = Math.PI / 180;

// All of these are first guesses. They have to be tried on the road.
/** On the way. More for a phone that says itself how far off it can be, up to a limit. */
const NEAR_M = 50;
const FAR_M = 75;
/** A position that can be further off than this says nothing. */
const USELESS_M = 100;
export const isRough = ({ accuracy }: Fix) => !(accuracy <= USELESS_M);
/** Further off than this it is on the way only when it goes the same direction. */
const ASIDE_M = 25;
const ALONG = 60;
const BACKWARDS = 120;
const LOST_AFTER_MS = 5000;
const LOST_AFTER_SEEN = 3;
const EARLY = { seconds: 25, least: 200, most: 1500 };
const NOW = { seconds: 6, least: 30 };
const PASSED_M = 10;
/** A wide crossing still bends for most of this. "Go on" sounds like straight on in there. */
const TURNED_M = 100;
const LONG_M = 1000;
const ARRIVED_M = 30;
/** Next to the place, and as good as standing still. */
const STOPPED_BY = { metres: 60, left: 150, speed: 2 };
/** In front of it, and slow enough to be looking for the entrance. */
const AT_THE_DOOR = { metres: 25, speed: 5 };
/** Whoever drives around this close to it is looking for a place to stop. */
const ALMOST_THERE_M = 100;
const MOVING = 1.5;
/** Faster than anybody drives. */
const MOST_SPEED = 45;
const BACK_M = 30;
const NOT_COMING_M = 100;
const STRAYED_M = 300;

const between = (value: number, least: number, most: number) =>
  Math.min(most, Math.max(least, value));

const nearOf = ({ accuracy }: Fix) => between(accuracy * 3, NEAR_M, FAR_M);
const asideOf = ({ accuracy }: Fix) => Math.max(ASIDE_M, accuracy * 2);

/** From one place to another, in metres to the east and to the north. */
const apart = (from: LatLng, to: LatLng) => ({
  east: (to.lng - from.lng) * M_PER_DEGREE * Math.cos(from.lat * RAD),
  north: (to.lat - from.lat) * M_PER_DEGREE,
});

export const metresBetween = (from: LatLng, to: LatLng) => {
  const { east, north } = apart(from, to);
  return Math.hypot(east, north);
};

const bearingOf = (east: number, north: number) =>
  (Math.atan2(east, north) / RAD + 360) % 360;

const angleBetween = (a: number, b: number) => {
  const angle = Math.abs(a - b) % 360;
  return angle > 180 ? 360 - angle : angle;
};

export const trackOf = (
  { line, steps }: Directions,
  to?: LatLng,
  from?: LatLng,
): Track => {
  const points = decodePolyline(line, 6);
  const metres = [0];
  for (let i = 1; i < points.length; i += 1) {
    const [a, b] = [points[i - 1], points[i]].map(([lat, lng]) => ({ lat, lng }));
    metres.push(metres[i - 1] + metresBetween(a, b));
  }
  return {
    points,
    metres,
    total: metres[metres.length - 1],
    turns: steps.map((step) => ({
      ...step,
      metres: metres[Math.min(step.at, metres.length - 1)],
    })),
    to,
    from,
  };
};

/** A car that nothing is known of yet. */
export const begin = (): Drive => ({
  metres: 0,
  off: Infinity,
  joined: false,
  next: 1,
  arrived: false,
  speed: 0,
  heading: null,
  measured: null,
  at: null,
  onTrackAt: null,
  last: null,
  anchor: null,
  away: null,
  back: null,
  nearest: Infinity,
  said: { early: 0, now: 0, after: 0 },
});

/** How long the rest of the way takes, going by what the server said of each step. */
export const secondsLeft = ({ turns }: Track, metres: number): number =>
  turns.reduce((sum, { seconds, metres: from }, i) => {
    const to = turns[i + 1]?.metres ?? from;
    if (metres >= to) return sum;
    return sum + (metres <= from ? seconds : (seconds * (to - metres)) / (to - from));
  }, 0);

type Spot = {
  metres: number;
  off: number;
  /** Which way the road goes there, and which way the car is from there. */
  bearing: number;
  toCar: number;
};

/**
 * The place on the way that a car is at. The closest one, but the way can come past here
 * again: on the other side of the road after turning around, or on one that crosses. So it
 * matters as well which way the car goes, and where it should be by now.
 */
const spotOf = (
  { points, metres }: Track,
  car: LatLng,
  { from, to, expected, heading }: {
    from: number;
    to: number;
    expected: number;
    heading: number | null;
  },
): Spot | null => {
  let best: (Spot & { cost: number }) | null = null;
  for (let i = 0; i < points.length - 1; i += 1) {
    const [begins, ends] = [metres[i], metres[i + 1]];
    const length = ends - begins;
    if (!length || ends < from || begins > to) continue;
    const a = apart(car, { lat: points[i][0], lng: points[i][1] });
    const b = apart(car, { lat: points[i + 1][0], lng: points[i + 1][1] });
    const [east, north] = [b.east - a.east, b.north - a.north];
    const part = between(
      -(a.east * east + a.north * north) / (east * east + north * north),
      Math.max(0, (from - begins) / length),
      Math.min(1, (to - begins) / length),
    );
    const [x, y] = [a.east + east * part, a.north + north * part];
    const off = Math.hypot(x, y);
    const along = begins + length * part;
    const bearing = bearingOf(east, north);
    const cost =
      off +
      Math.min(30, Math.abs(along - expected) / 5) +
      (heading !== null && angleBetween(heading, bearing) > 100 ? 30 : 0);
    if (!best || cost < best.cost) {
      best = { metres: along, off, bearing, toCar: bearingOf(-x, -y), cost };
    }
  }
  return best;
};

/** How fast the car goes and which way, also when the phone does not say. */
const movementOf = (drive: Drive, fix: Fix, seconds: number) => {
  const moved = drive.last ? metresBetween(drive.last, fix) : 0;
  const speed =
    fix.speed !== null && fix.speed >= 0
      ? fix.speed
      : drive.last && seconds > 0
        ? drive.speed * 0.7 + (moved / seconds) * 0.3
        : drive.speed;
  // From one second to the next a phone moves as much by mistake as with the car.
  const isFar = !drive.anchor || metresBetween(drive.anchor, fix) > 25;
  const { east, north } = drive.anchor ? apart(drive.anchor, fix) : { east: 0, north: 0 };
  const measured = isFar && drive.anchor ? bearingOf(east, north) : drive.measured;
  return {
    speed,
    measured,
    heading:
      fix.heading !== null && speed > MOVING ? fix.heading : (measured ?? drive.heading),
    anchor: isFar ? { lat: fix.lat, lng: fix.lng } : drive.anchor,
  };
};

/** What to say here, if anything. Notes in `drive` that it was said. */
const speak = ({ turns }: Track, drive: Drive): Said | null => {
  const last = turns.length - 1;
  const { metres, speed, said } = drive;
  // Whatever is behind the car already is not said any more.
  let turn = said.now + 1;
  while (turn < last && turns[turn].metres < metres - PASSED_M) turn += 1;

  const before = turns[turn - 1];
  const leg = turns[turn].metres - before.metres;
  const left = turns[turn].metres - metres;
  const isPastPrevious = metres >= before.metres;
  const nowAt = Math.max(NOW.least, speed * NOW.seconds);

  if (turn < last && isPastPrevious && left <= nowAt) {
    drive.said = { ...said, now: turn };
    return { kind: "now", turn, metres: left };
  }
  if (
    said.early < turn &&
    isPastPrevious &&
    // There is no time for two sentences between turns that are this close.
    leg >= EARLY.least &&
    left <= between(speed * EARLY.seconds, EARLY.least, EARLY.most) &&
    left > nowAt + speed * 2
  ) {
    drive.said = { ...said, early: turn };
    return { kind: "early", turn, metres: left };
  }
  const passed = turn - 1;
  if (
    passed > 0 &&
    said.now === passed &&
    said.after < passed &&
    said.early < turn &&
    leg > LONG_M &&
    before.after &&
    metres >= before.metres + TURNED_M
  ) {
    drive.said = { ...said, after: passed };
    return { kind: "after", turn: passed, metres: left };
  }
  return null;
};

const isLost = (away: Drive["away"], now: number) =>
  away !== null && away.seen >= LOST_AFTER_SEEN && now - away.since >= LOST_AFTER_MS;

/** Far from where this way was asked for, and still not on it. */
const hasStrayed = ({ from, points }: Track, car: LatLng) => {
  if (!from) return false;
  const gap = metresBetween(from, { lat: points[0][0], lng: points[0][1] });
  return metresBetween(from, car) > Math.max(STRAYED_M, gap + NOT_COMING_M);
};

/**
 * Takes in one position. `lost` for as long as the car is away from the way, and `follows`
 * while it goes along it.
 */
export const advance = (
  track: Track,
  before: Drive,
  fix: Fix,
): { drive: Drive; say: Said | null; lost: boolean; follows: boolean } => {
  const isOld = before.at !== null && fix.at <= before.at;
  if (before.arrived || isOld || isRough(fix)) {
    return { drive: before, say: null, lost: false, follows: false };
  }

  const seconds = before.at === null ? 0 : (fix.at - before.at) / 1000;
  const drive: Drive = {
    ...before,
    ...movementOf(before, fix, seconds),
    at: fix.at,
    last: { lat: fix.lat, lng: fix.lng },
  };
  const isMoving = drive.speed > MOVING;
  // The longer it was not seen on the way, the further it can be.
  const unseen =
    before.onTrackAt === null ? 0 : Math.max(0, fix.at - before.onTrackAt) / 1000;
  const reach = before.joined ? 100 + MOST_SPEED * unseen : Infinity;
  const spot = spotOf(track, fix, {
    from: Math.max(0, before.metres - reach),
    to: Math.min(track.total, before.metres + reach),
    expected: before.metres + drive.speed * Math.min(5, seconds),
    heading: drive.heading,
  });
  if (!spot) return { drive, say: null, lost: false, follows: false };
  drive.off = spot.off;

  // The phone knows at once that the car turned, and where it was before cannot be wrong
  // for long. One of them is enough.
  const angle = Math.min(
    ...[drive.heading, drive.measured].map((heading) =>
      heading === null ? 180 : angleBetween(heading, spot.bearing),
    ),
  );
  const isAlong = angle <= ALONG || drive.heading === null;
  const wasLost = isLost(before.away, fix.at);
  // Once it is away, it takes more to believe that it is back.
  const near = before.away ? NEAR_M : Math.max(nearOf(fix), fix.accuracy);
  // Going by where it was before, the direction is as wrong as the positions are.
  const knowsDirection = fix.heading !== null && isMoving;
  // Straight on where the way turns: the closest place is still the corner behind it.
  const isPastCorner =
    drive.heading !== null && angleBetween(spot.toCar, drive.heading) < ALONG;
  const isBeside =
    spot.off > near ||
    (!isAlong && wasLost) ||
    (knowsDirection && spot.off > asideOf(fix) && (!isAlong || isPastCorner));

  // Nobody is there with a turn still ahead: the station can be across the road, where the
  // way only gets after turning around.
  const along = isBeside ? before.metres : spot.metres;
  const last = track.turns.length - 1;
  const hasTurnAhead = track.turns.some(
    ({ metres }, i) => i > 0 && i < last && metres > along,
  );
  const left = track.total - along;
  const toDoor = track.to ? metresBetween(track.to, fix) : Infinity;
  const isThere =
    before.joined &&
    !hasTurnAhead &&
    ((!isBeside && isAlong && left <= ARRIVED_M) ||
      (left <= STOPPED_BY.left &&
        ((toDoor <= AT_THE_DOOR.metres && drive.speed < AT_THE_DOOR.speed) ||
          (toDoor <= STOPPED_BY.metres && drive.speed < STOPPED_BY.speed))));
  if (isThere) {
    drive.arrived = true;
    drive.metres = along;
    return {
      drive,
      say: { kind: "arrived", turn: last, metres: left },
      lost: false,
      follows: true,
    };
  }

  if (isBeside) {
    drive.back = null;
    drive.nearest = Math.min(before.nearest, spot.off);
    const isAlmostThere = !hasTurnAhead && toDoor <= ALMOST_THERE_M;
    // The line on the map goes straight over the water, and the ship does not.
    const isSailing =
      track.turns[before.next].kind === "ferry" &&
      track.turns[before.next - 1].kind === "ferry";
    const isElsewhere = before.joined
      ? isMoving && !isAlmostThere && !isSailing
      : (isMoving && spot.off > drive.nearest + NOT_COMING_M) || hasStrayed(track, fix);
    // It stays away when it stops: a red light does not bring it back.
    if (isElsewhere && fix.accuracy <= NEAR_M) {
      drive.away = {
        since: before.away?.since ?? fix.at,
        seen: (before.away?.seen ?? 0) + 1,
      };
    }
    return { drive, say: null, lost: isLost(drive.away, fix.at), follows: false };
  }

  if (wasLost) {
    // It may have to make a turn that it heard of before.
    const behind = track.turns.filter(({ metres }) => metres <= spot.metres).length - 1;
    drive.said = {
      early: Math.min(before.said.early, behind),
      now: Math.min(before.said.now, behind),
      after: Math.min(before.said.after, behind),
    };
  }
  drive.away = null;
  const isBackwards = isMoving && angle > BACKWARDS;
  drive.back = isBackwards
    ? (before.back ?? { since: fix.at, from: before.metres })
    : isAlong
      ? null
      : before.back;
  // At a corner the car can go straight on as well. Until it is clear that it took the turn,
  // it did not.
  if (isAlong || isBackwards || !before.joined) {
    drive.metres = spot.metres;
    drive.onTrackAt = fix.at;
  }
  drive.joined = true;
  const next = track.turns.findIndex(
    ({ metres }, i) => i > 0 && metres + PASSED_M > drive.metres,
  );
  drive.next = next < 0 ? last : next;

  if (
    drive.back &&
    fix.at - drive.back.since >= LOST_AFTER_MS &&
    drive.back.from - spot.metres >= BACK_M
  ) {
    drive.away = { since: drive.back.since, seen: LOST_AFTER_SEEN };
    return { drive, say: null, lost: true, follows: false };
  }
  const follows = isAlong && !drive.back;
  return { drive, say: follows ? speak(track, drive) : null, lost: false, follows };
};

/** The place that far along the way. */
export const placeOn = ({ points, metres }: Track, along: number): LatLng => {
  const after = metres.findIndex((value) => value >= along);
  const i = after < 0 ? points.length - 1 : after;
  if (i === 0) return { lat: points[0][0], lng: points[0][1] };
  const [a, b] = [points[i - 1], points[i]];
  const part = between((along - metres[i - 1]) / (metres[i] - metres[i - 1] || 1), 0, 1);
  return { lat: a[0] + (b[0] - a[0]) * part, lng: a[1] + (b[1] - a[1]) * part };
};
