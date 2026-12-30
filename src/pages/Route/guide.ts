import type { Directions } from "../../api/directions";
import {
  advance,
  begin,
  isRough,
  placeOn,
  trackOf,
  type Drive,
  type Fix,
  type Said,
  type Track,
} from "./guidance";
import { asked, follows, mayAsk, newlyAsked, refused, type Rerouting } from "./rerouting";

type LatLng = { lat: number; lng: number };

/** A question for another way, from a car that left the one it had. */
export type Ask = { from: LatLng; heading: number | null };

export type Speech = Said | { kind: "asking" | "found" };

export type Guide = {
  directions: Directions;
  track: Track;
  drive: Drive;
  rerouting: Rerouting;
  /** Where to show the car. */
  car: (LatLng & { heading: number | null }) | null;
  /** The last thing to say, and the last question. Each is a new object when it is new. */
  say: Speech | null;
  ask: Ask | null;
  isAsking: boolean;
  isLost: boolean;
  isQuiet: boolean;
  /** The phone does say something, but only knows roughly where it is. */
  isRough: boolean;
};

export type GuideEvent =
  | { type: "fix"; fix: Fix }
  /** Nothing was heard of the phone for a while. */
  | { type: "quiet" }
  | { type: "found"; ask: Ask; directions: Directions }
  | { type: "failed"; ask: Ask }
  /** The driver wants it to try once more. */
  | { type: "again" };

export const newGuide = ({
  directions,
  to,
  from,
  foundAt,
}: {
  directions: Directions;
  to: LatLng;
  /** Where the person was when it was asked for. */
  from: LatLng;
  foundAt: number;
}): Guide => ({
  directions,
  track: trackOf(directions, to, from),
  drive: begin(),
  rerouting: newlyAsked(foundAt),
  car: null,
  say: null,
  ask: null,
  isAsking: false,
  isLost: false,
  isQuiet: false,
  isRough: false,
});

const UNSURE_MS = 10_000;

export type GuideState = "waiting" | "joining" | "driving" | "away" | "arrived";

export const stateOf = ({ drive, isLost, isQuiet }: Guide): GuideState => {
  if (drive.arrived) return "arrived";
  if (isQuiet || drive.at === null) return "waiting";
  if (isLost) return "away";
  if (!drive.joined) return "joining";
  // It is heard of, but not well enough to know where on the way it is. The turn on the
  // screen could be behind it by now.
  return drive.at - (drive.onTrackAt ?? drive.at) >= UNSURE_MS ? "waiting" : "driving";
};

const askFrom = (guide: Guide, now: number): Guide => ({
  ...guide,
  ask: { from: guide.drive.last!, heading: guide.drive.heading },
  isAsking: true,
  rerouting: asked(guide.rerouting, now),
  say: { kind: "asking" },
});

const hear = (guide: Guide, fix: Fix): Guide => {
  const { drive, say, lost, follows: isOnTrack } = advance(guide.track, guide.drive, fix);
  // It did not count: too old, or the phone does not know where it is.
  if (drive === guide.drive) {
    // The first one is often rough. Only one that stays like that is worth mentioning.
    return guide.isQuiet && !guide.isRough && isRough(fix)
      ? { ...guide, isRough: true }
      : guide;
  }

  const place = isOnTrack ? placeOn(guide.track, drive.metres) : drive.last!;
  const next: Guide = {
    ...guide,
    drive,
    car: { ...place, heading: drive.heading },
    say: say ?? guide.say,
    isLost: lost,
    isQuiet: false,
    isRough: false,
    rerouting: follows(guide.rerouting, isOnTrack ? fix.at : null),
  };
  return lost && !next.isAsking && mayAsk(next.rerouting, fix.at)
    ? askFrom(next, fix.at)
    : next;
};

/** What becomes of a drive when something happens. Changes nothing itself. */
export const guide = (state: Guide, event: GuideEvent): Guide => {
  switch (event.type) {
    case "fix":
      return hear(state, event.fix);
    case "quiet":
      return { ...state, isQuiet: true, say: null };
    case "again":
      return state.drive.last && !state.isAsking
        ? askFrom(
            { ...state, rerouting: { ...state.rerouting, failures: 0, gaveUp: false } },
            state.drive.at!,
          )
        : state;
    case "failed":
      return event.ask === state.ask
        ? { ...state, isAsking: false, rerouting: refused(state.rerouting) }
        : state;
    case "found": {
      if (event.ask !== state.ask) return state;
      // The car found the way back by itself.
      if (!state.isLost) return { ...state, isAsking: false };
      const { at, last, anchor, speed, heading, measured } = state.drive;
      return {
        ...state,
        directions: event.directions,
        track: trackOf(event.directions, state.track.to, event.ask.from),
        // The same car, on another way.
        drive: { ...begin(), at, last, anchor, speed, heading, measured },
        rerouting: { ...state.rerouting, failures: 0 },
        say: { kind: "found" },
        isAsking: false,
        isLost: false,
      };
    }
  }
};
