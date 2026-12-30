import { describe, expect, it } from "vitest";
import { begin, metresBetween, secondsLeft, trackOf } from "../guidance";
import {
  DIRECTIONS,
  START,
  TRACK,
  cruise,
  fixAt,
  follow,
  placeAt,
} from "./drive";

const { turns, total } = TRACK;
const last = turns.length - 1;
const legInto = (turn: number) => turns[turn].metres - turns[turn - 1].metres;
/** How sharp a turn is, in degrees. */
const bendAt = (turn: number) => {
  const { metres } = turns[turn];
  const bend = Math.abs(placeAt(metres + 2).heading - placeAt(metres - 2).heading);
  return Math.min(bend, 360 - bend);
};
const kinds = (said: { kind: string; turn: number }[], kind: string) =>
  said.filter((one) => one.kind === kind).map(({ turn }) => turn);

describe("the way", () => {
  it("is as long as the server says, and every turn is somewhere on it", () => {
    expect(total / 1000).toBeCloseTo(DIRECTIONS.km, 0);
    expect(turns).toHaveLength(14);
    expect(turns[0].metres).toBe(0);
    expect(turns[last].metres).toBe(total);
    turns.slice(1).forEach(({ metres }, i) => expect(metres).toBeGreaterThanOrEqual(turns[i].metres));
  });

  it("takes as long as what is left of the steps", () => {
    expect(secondsLeft(TRACK, 0)).toBeCloseTo(DIRECTIONS.minutes * 60, -1);
    expect(secondsLeft(TRACK, total)).toBe(0);
    // Halfway the fourth step half of its time is left.
    const middle = (turns[4].metres + turns[5].metres) / 2;
    const rest = DIRECTIONS.steps.slice(5).reduce((sum, { seconds }) => sum + seconds, 0);
    expect(secondsLeft(TRACK, middle)).toBeCloseTo(rest + DIRECTIONS.steps[4].seconds / 2, 0);
  });
});

describe.each([1, 2, 3, 4, 5])("a whole drive with a phone that is 15 m off (%i)", (seed) => {
  const { said, lostAt, drive } = follow(cruise(0, total + 20, { wobble: 15, seed }));

  it("says every turn right before it, once and in order", () => {
    const now = kinds(said, "now");
    expect(now).toEqual([...new Set(now)].sort((a, b) => a - b));
    turns.slice(1, last).forEach((_, i) => {
      // There is no time for the second of two turns that are twenty metres apart. It was
      // in the sentence for the first one.
      const isInTheOneBefore = legInto(i + 1) < 60 && turns[i].now.includes("Lalu, ");
      if (!isInTheOneBefore) expect(now).toContain(i + 1);
    });
    said
      .filter(({ kind }) => kind === "now")
      .forEach(({ turn, metres }) => {
        expect(metres).toBeGreaterThan(legInto(turn) < 100 ? -10 : 15);
        expect(metres).toBeLessThanOrEqual(75);
      });
  });

  it("warns once well before each turn, unless the one before it is close", () => {
    const warned = kinds(said, "early");
    expect(warned).toEqual([...new Set(warned)]);
    turns.forEach((_, turn) => {
      if (turn && legInto(turn) >= 400) expect(warned).toContain(turn);
      if (turn && legInto(turn) < 200) expect(warned).not.toContain(turn);
    });
  });

  // The voice said "right" while the car still had to turn left.
  it("does not say a turn before the one that comes first is made", () => {
    said
      .filter(({ kind, turn }) => kind === "now" && turn > 1)
      .forEach(({ turn, second }) => {
        // Nobody can tell from the direction that the car took a slight one. Then it is as
        // early as the phone is wrong.
        const isSharp = bendAt(turn - 1) > 70;
        expect(second * 10).toBeGreaterThan(turns[turn - 1].metres - (isSharp ? 1 : 16));
      });
  });

  it("never thinks that the car left the way, and says when it is there", () => {
    expect(lostAt).toEqual([]);
    expect(kinds(said, "arrived")).toEqual([last]);
    expect(drive.arrived).toBe(true);
  });
});

it("warns earlier at speed: twenty-five seconds before the turn", () => {
  // The longest stretch: 3.7 km along Jalan Jenderal Sudirman.
  const turn = turns.findIndex((_, i) => i > 0 && legInto(i) > 3000);
  const from = turns[turn - 1].metres + 50;
  const warningAt = (speed: number) =>
    follow(cruise(from, turns[turn].metres, { speed }), { ...begin(), metres: from, next: turn })
      .said.find(({ kind }) => kind === "early")!.metres;
  expect(warningAt(28)).toBeGreaterThan(650);
  expect(warningAt(28)).toBeLessThanOrEqual(700);
  expect(warningAt(12)).toBeLessThanOrEqual(300);
  // In a traffic jam it still comes in time to change lanes.
  expect(warningAt(2)).toBeGreaterThan(190);
  expect(warningAt(2)).toBeLessThanOrEqual(200);
});

it("says how far it goes on after a turn, only when that is more than a kilometre", () => {
  const { said } = follow(cruise(0, total));
  const long = turns.flatMap((_, turn) => (turn > 1 && legInto(turn) > 1000 ? [turn - 1] : []));
  expect(long.length).toBeGreaterThan(0);
  expect(kinds(said, "after")).toEqual(long.filter((turn) => turns[turn].after));
});

// Left into Jalan Medan Merdeka Barat. The way still bends for ninety metres after that turn
// begins, and "Lanjutkan" in the middle of a crossing sounds like straight on.
describe("a turn on a wide crossing", () => {
  const turn = 5;
  const at = turns[turn].metres;
  const before = { ...begin(), metres: at - 200, next: turn };

  it("is over before the car hears how far it goes on", () => {
    const { said } = follow(cruise(at - 200, at + 300), before);
    const after = said.find(({ kind }) => kind === "after")!;
    const saidAt = turns[turn + 1].metres - after.metres;
    const bend = Math.abs(placeAt(saidAt).heading - placeAt(at + 300).heading);
    expect(bend).toBeLessThan(15);
  });

  it("does not tell a car to go on that went straight on instead", () => {
    const { lat, lng, heading } = placeAt(at - 5);
    const [north, east] = [Math.cos((heading * Math.PI) / 180), Math.sin((heading * Math.PI) / 180)];
    const straight = Array.from({ length: 25 }, (_, i) => ({
      ...fixAt(20 + i, at),
      lat: lat + (north * i * 10) / 111_195,
      lng: lng + (east * i * 10) / 111_195 / Math.cos((lat * Math.PI) / 180),
      heading,
    }));
    const { said, lostAt } = follow([...cruise(at - 200, at - 5), ...straight], before);
    expect(kinds(said, "after")).toEqual([]);
    expect(lostAt.length).toBeGreaterThan(0);
  });

  it("is not followed by how far it goes on when the next turn was announced already", () => {
    // So fast that the next one, a kilometre further, is announced right away.
    const { said } = follow(cruise(at - 200, at + 600, { speed: 40 }), before);
    expect(said.map(({ kind, turn: to }) => `${kind} ${to}`)).toEqual([
      `now ${turn}`,
      `early ${turn + 1}`,
    ]);
  });
});

describe("a car that leaves the way", () => {
  // Where the way turns left into Jalan Mohammad Husni Thamrin, it goes straight on.
  const at = turns[9].metres + 500;

  it("is noticed after five seconds more than fifty metres off", () => {
    const away = Array.from({ length: 20 }, (_, i) =>
      fixAt(60 + i, at + i * 2, { aside: i * 9 }),
    );
    const { lostAt } = follow([...cruise(at - 590, at), ...away], {
      ...begin(),
      metres: at - 590,
      next: 10,
    });
    // More than fifty metres off since the sixth second.
    expect(lostAt[0]).toBe(71);
  });

  // At a red light, a hundred metres past the turn that it missed.
  it("is still away when it stops, and when the phone is less sure for a moment", () => {
    // On a street next to it, in the same direction.
    const away = Array.from({ length: 12 }, (_, i) => fixAt(i, at + i * 10, { aside: 80 }));
    const waiting = Array.from({ length: 30 }, (_, i) =>
      fixAt(12 + i, at + 110, { aside: 80, speed: 0, accuracy: i % 7 ? 10 : 90 }),
    );
    const { lostAt } = follow([...away, ...waiting], {
      ...begin(),
      metres: at,
      next: 10,
      joined: true,
    });
    expect(lostAt[0]).toBe(5);
    expect(lostAt).toHaveLength(12 + 30 - 5);
  });

  // It went straight on where the way turns left, and heard "go on for a kilometre".
  it("is noticed soon when it misses a turn, and hears nothing about the road it is not on", () => {
    const turn = turns.findIndex((one, i) => i > 3 && one.kind === "left");
    const corner = placeAt(turns[turn].metres - 1);
    const rad = (corner.heading * Math.PI) / 180;
    const straight = Array.from({ length: 30 }, (_, i) => ({
      ...fixAt(20 + i, 0),
      lat: corner.lat + (Math.cos(rad) * i * 10) / 111_195,
      lng:
        corner.lng +
        (Math.sin(rad) * i * 10) / 111_195 / Math.cos((corner.lat * Math.PI) / 180),
      heading: corner.heading,
    }));
    const from = turns[turn].metres - 200;
    const driving = { ...begin(), metres: from, next: turn, joined: true };
    const { said, lostAt } = follow([...cruise(from, from + 190), ...straight], driving);
    expect(said.filter(({ second }) => second > 20)).toEqual([]);
    // Ten metres a second: not more than a hundred metres past the corner.
    expect(lostAt[0]).toBeLessThanOrEqual(30);
  });

  // Twelve metres past the corner by mistake. It still goes the way it went before that.
  it("still sees a turn that it has to make, when the phone puts it past that", () => {
    const { metres } = turns[1];
    expect(bendAt(1)).toBeGreaterThan(70);
    const past = fixAt(20, metres + 12);
    const { heading } = placeAt(metres - 2);
    const before = follow(cruise(0, metres - 3)).drive;
    expect(follow([{ ...past, heading }], before).drive.next).toBe(1);
    expect(follow([past], before).drive.next).toBe(2);
  });

  it("hears nothing while it only crosses the way", () => {
    const on = placeAt(turns[10].metres - 100);
    const across = ((on.heading + 90) * Math.PI) / 180;
    const fixes = Array.from({ length: 9 }, (_, i) => ({
      ...fixAt(i, 0),
      lat: on.lat + (Math.cos(across) * (i - 4) * 10) / 111_195,
      lng: on.lng + (Math.sin(across) * (i - 4) * 10) / 111_195,
      heading: (on.heading + 90) % 360,
    }));
    expect(follow(fixes, { ...begin(), metres: turns[10].metres - 100, next: 10, joined: true }).said).toEqual([]);
  });

  it("hears the turn again that it missed when it comes back to it", () => {
    const turn = 10;
    const near = turns[turn].metres;
    const first = follow(cruise(near - 200, near - 20), {
      ...begin(),
      metres: near - 200,
      next: turn,
      joined: true,
    });
    expect(kinds(first.said, "now")).toEqual([turn]);
    const away = Array.from({ length: 20 }, (_, i) =>
      fixAt(20 + i, near - 20, { aside: -60 - i * 5 }),
    );
    const again = follow(
      [...away, ...cruise(near - 300, near - 20, { since: 60 })],
      first.drive,
    );
    expect(again.lostAt.length).toBeGreaterThan(0);
    expect(kinds(again.said, "now")).toEqual([turn]);
  });

  // The map has a straight line over the water, and the ship goes its own way.
  it("is not lost on a ferry", () => {
    const crossing = Array.from({ length: 60 }, (_, i) => fixAt(i, at + i * 8, { aside: 400, speed: 8 }));
    const sailing = { ...begin(), metres: at, next: 10, joined: true };
    const ferry = (...kinds: number[]) => ({
      ...TRACK,
      turns: turns.map((turn, i) => (kinds.includes(i) ? { ...turn, kind: "ferry" as const } : turn)),
    });
    expect(follow(crossing, sailing, ferry(9, 10)).lostAt).toEqual([]);
    // Off the ship again, or still on the road to it.
    expect(follow(crossing, sailing, ferry(8, 9)).lostAt).not.toEqual([]);
    expect(follow(crossing, sailing, ferry(10, 11)).lostAt).not.toEqual([]);
  });

  it("says nothing any more", () => {
    const away = Array.from({ length: 60 }, (_, i) => fixAt(i, at + i * 10, { aside: 90 }));
    expect(follow(away, { ...begin(), metres: at, next: 10, joined: true }).said).toEqual([]);
  });

  it("is noticed as well when it drives back the way it came", () => {
    const back = Array.from({ length: 30 }, (_, i) => {
      const fix = fixAt(i, at - i * 10);
      return { ...fix, heading: (fix.heading! + 180) % 360 };
    });
    expect(follow(back, { ...begin(), metres: at, next: 10, joined: true }).lostAt[0]).toBeLessThan(15);
  });
});

describe("a phone that is wrong", () => {
  const at = turns[9].metres + 800;
  const driving = { ...begin(), metres: at, next: 10, joined: true };

  it("does not count once: one position 400 m away changes nothing", () => {
    const fixes = cruise(at, at + 400);
    fixes[20] = { ...fixes[20], ...placeAt(at + 200, 400) };
    const { lostAt, drive } = follow(fixes, driving);
    expect(lostAt).toEqual([]);
    expect(drive.metres).toBeCloseTo(at + 400, -1);
  });

  // By chance on the way again, but five kilometres further.
  it("does not count once either when that is on a later part of the way", () => {
    const fixes = cruise(at, at + 400);
    fixes[20] = { ...fixes[20], ...placeAt(at + 5000) };
    const { lostAt, drive, said } = follow(fixes, driving);
    expect(lostAt).toEqual([]);
    expect(drive.metres).toBeCloseTo(at + 400, -1);
    expect(said).toEqual([]);
  });

  it("is not believed about leaving the way while it can be further off than that", () => {
    const fixes = Array.from({ length: 30 }, (_, i) =>
      fixAt(i, at + i * 10, { aside: 90, accuracy: 70 }),
    );
    expect(follow(fixes, driving).lostAt).toEqual([]);
  });

  it("does not count while it says itself that it is not sure", () => {
    const fixes = Array.from({ length: 30 }, (_, i) =>
      fixAt(i, at + i * 10, { aside: 80, accuracy: 90 }),
    );
    expect(follow(fixes, driving).lostAt).toEqual([]);
  });

  it("does not move a car that stands still at a traffic light", () => {
    const fixes = Array.from({ length: 30 }, (_, i) => fixAt(i, at, { aside: 70, speed: 0 }));
    expect(follow(fixes, driving).lostAt).toEqual([]);
  });

  it("does not have to know how fast it goes", () => {
    const { said, lostAt } = follow(
      cruise(0, total, { wobble: 5 }).map((fix) => ({ ...fix, speed: null, heading: null })),
    );
    expect(lostAt).toEqual([]);
    const now = kinds(said, "now");
    turns.slice(1, last).forEach((_, i) => {
      if (legInto(i + 1) >= 100) expect(now).toContain(i + 1);
    });
  });
});

describe("when nothing is heard of the car for a while", () => {
  it("goes on after a tunnel of half a minute", () => {
    const at = turns[9].metres + 800;
    const { lostAt, drive } = follow(
      [...cruise(at, at + 100), ...cruise(at + 700, at + 900, { since: 40 })],
      { ...begin(), metres: at, next: 10, joined: true },
    );
    expect(lostAt).toEqual([]);
    expect(drive.metres).toBeCloseTo(at + 900, -1);
  });

  // The phone rang, and the app was away for five minutes.
  it("does not say the turns that were passed meanwhile", () => {
    const from = turns[4].metres + 100;
    const to = turns[9].metres + 300;
    const { said, drive } = follow(
      [...cruise(from, from + 50), ...cruise(to, to + 50, { since: 300 })],
      { ...begin(), metres: from, next: 5, joined: true },
    );
    expect(said.filter(({ second }) => second >= 300 && second < 302)).toEqual([]);
    expect(drive.next).toBe(10);
  });
});

describe("before the car is on the way", () => {
  // The middle of the park, 310 m from the road where the way begins.
  const park = { lat: -6.1754, lng: 106.8272 };

  it("is not away from it, however long that takes", () => {
    const waiting = Array.from({ length: 60 }, (_, i) => ({
      ...fixAt(i, 0),
      ...park,
      speed: 0,
    }));
    const { lostAt, drive } = follow(waiting);
    expect(lostAt).toEqual([]);
    expect(drive.joined).toBe(false);
    expect(drive.off).toBeGreaterThan(250);
  });

  it("begins once it gets there", () => {
    const [lat, lng] = TRACK.points[0];
    const walk = Array.from({ length: 32 }, (_, i) => ({
      ...fixAt(i, 0),
      lat: park.lat + ((lat - park.lat) * i) / 31,
      lng: park.lng + ((lng - park.lng) * i) / 31,
      heading: 90,
    }));
    const { lostAt, drive } = follow(walk);
    expect(lostAt).toEqual([]);
    expect(drive.joined).toBe(true);
  });

  it("is lost when it drives off somewhere else instead", () => {
    const away = Array.from({ length: 60 }, (_, i) => ({
      ...fixAt(i, 0),
      lat: park.lat,
      lng: park.lng - i * 0.0001,
      heading: 270,
    }));
    expect(follow(away).lostAt.length).toBeGreaterThan(0);
  });
});

// Out along a road, around, and back on the other side of it.
describe("a way that passes the same place twice", () => {
  const step = (kind: string, at: number, km: number) => ({
    kind,
    at,
    km,
    seconds: km * 100,
    text: `${kind} ${at}`,
    early: `${kind} ${at}`,
    now: `${kind} ${at}`,
    after: "",
  });
  // 1 km east, 12 m south, and 1 km back west.
  const encode = (points: [number, number][]) => {
    let [lat, lng] = [0, 0];
    const number = (value: number) => {
      let rest = value < 0 ? ~(value << 1) : value << 1;
      let text = "";
      while (rest >= 0x20) {
        text += String.fromCharCode((0x20 | (rest & 0x1f)) + 63);
        rest >>= 5;
      }
      return text + String.fromCharCode(rest + 63);
    };
    return points
      .map(([y, x]) => {
        const [a, b] = [Math.round(y * 1e6), Math.round(x * 1e6)];
        const text = number(a - lat) + number(b - lng);
        [lat, lng] = [a, b];
        return text;
      })
      .join("");
  };
  const M = 1 / 111_195;
  const track = trackOf({
    km: 2.012,
    minutes: 3.4,
    toll: false,
    ferry: false,
    line: encode([
      [0, 100],
      [0, 100 + 500 * M],
      [0, 100 + 1000 * M],
      [-12 * M, 100 + 1000 * M],
      [-12 * M, 100 + 500 * M],
      [-12 * M, 100],
    ]),
    steps: [step("start", 0, 1), step("uturnRight", 2, 1.012), step("arrive", 5, 0)] as never,
  });
  const fix = (second: number, east: number, north: number, heading: number | null) => ({
    lat: north * M,
    lng: 100 + east * M,
    accuracy: 10,
    speed: 10,
    heading,
    at: START + second * 1000,
  });

  it.each([
    ["with a compass", true],
    ["without one", false],
  ])("does not jump to the other side of the road, %s", (_, compass) => {
    // The phone puts the car right in between, and at times on the other side.
    const out = Array.from({ length: 98 }, (__, i) =>
      fix(i, i * 10, i % 3 ? -5 : -8, compass ? 90 : null),
    );
    const trip = follow(out, begin(), track);
    expect(trip.drive.metres).toBeGreaterThan(950);
    expect(trip.drive.metres).toBeLessThan(990);
    expect(trip.said.map(({ kind, turn }) => `${kind} ${turn}`)).toEqual(["early 1", "now 1"]);
    expect(trip.lostAt).toEqual([]);

    const back = Array.from({ length: 50 }, (__, i) =>
      fix(100 + i, 990 - i * 10, i % 3 ? -7 : -4, compass ? 270 : null),
    );
    const { drive, lostAt } = follow(back, trip.drive, track);
    expect(lostAt).toEqual([]);
    expect(drive.metres).toBeGreaterThan(1450);
    expect(drive.metres).toBeLessThan(1550);
  });
});

it("is there when the car stops next to the place, although the road goes on around it", () => {
  const to = placeAt(total - 45);
  const track = { ...TRACK, to: { lat: to.lat, lng: to.lng } };
  const driving = { ...begin(), metres: total - 200, next: last, joined: true };
  const fixes = [
    ...cruise(total - 200, total - 60),
    ...Array.from({ length: 4 }, (_, i) => fixAt(20 + i, total - 50, { speed: 0 })),
  ];
  expect(follow(fixes, driving, track).drive.arrived).toBe(true);
  // Just driving past is not enough.
  expect(follow(cruise(total - 200, total - 60), driving, track).drive.arrived).toBe(false);
});

// The station to Blok M is on the other side of the road: the way goes past it, turns
// around, and comes back.
it("is not there yet while there is a turn ahead", () => {
  const { lat, lng } = placeAt(total);
  const track = { ...TRACK, to: { lat, lng } };
  const around = turns[last - 1].metres;
  const driving = { ...begin(), metres: around - 200, next: last - 1, joined: true };
  const waiting = [
    ...cruise(around - 200, around - 20),
    ...Array.from({ length: 10 }, (_, i) => fixAt(20 + i, around - 20, { speed: 0 })),
  ];
  expect(metresBetween(placeAt(around - 20), track.to)).toBeLessThan(60);
  expect(follow(waiting, driving, track).drive.arrived).toBe(false);

  // One that turns into the street of the station thirteen metres before the end.
  const short = {
    ...TRACK,
    turns: [...turns.slice(0, last), { ...turns[last - 1], metres: total - 13 }, turns[last]],
  };
  const almost = follow(cruise(total - 200, total - 20), { ...driving, metres: total - 200 }, short);
  expect(almost.drive.arrived).toBe(false);
  expect(kinds(almost.said, "now")).toContain(last);
  expect(follow(cruise(total - 20, total, { since: 30, speed: 5 }), almost.drive, short).drive.arrived).toBe(true);
});

// The phone puts it past the last corner, but it still goes the way it went before that.
it("is not there before it took the last corner, whatever the phone says", () => {
  const around = turns[last - 1].metres;
  const track = { ...TRACK, total: around + 20, turns: [...turns.slice(0, last), { ...turns[last], metres: around + 20 }] };
  const driving = { ...begin(), metres: around - 60, next: last - 1, joined: true };
  const ahead = Array.from({ length: 5 }, (_, i) => ({
    ...fixAt(i, around + 5),
    heading: placeAt(around - 20).heading,
    speed: 4,
  }));
  expect(follow(ahead, driving, track).drive.arrived).toBe(false);
  expect(follow(ahead.map((fix) => ({ ...fix, heading: placeAt(around + 10).heading })), driving, track).drive.arrived).toBe(true);
});

it("says nothing after it is there", () => {
  const there = follow(cruise(total - 100, total), {
    ...begin(),
    metres: total - 100,
    next: last,
    joined: true,
  }).drive;
  expect(there.arrived).toBe(true);
  const { said, lostAt } = follow(
    Array.from({ length: 20 }, (_, i) => fixAt(60 + i, total, { aside: 100 })),
    there,
  );
  expect(said).toEqual([]);
  expect(lostAt).toEqual([]);
});
