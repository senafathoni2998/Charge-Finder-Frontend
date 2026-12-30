import { describe, expect, it } from "vitest";
import { guide, newGuide, stateOf, type Guide } from "../guide";
import { DIRECTIONS, START, TRACK, cruise, fixAt } from "./drive";

const [lat, lng] = TRACK.points[TRACK.points.length - 1];
const TO = { lat, lng };
const at = TRACK.turns[9].metres + 500;

const FROM = { lat: -6.1754, lng: 106.8272 };
const start = () => newGuide({ directions: DIRECTIONS, to: TO, from: FROM, foundAt: START });
const drive = (state: Guide, fixes: ReturnType<typeof cruise>) =>
  fixes.reduce((now, fix) => guide(now, { type: "fix", fix }), state);
/** Drives to the place, and then away from the way for that many seconds. */
const leave = (seconds: number, state = drive(start(), cruise(0, at, { speed: 40 }))) => {
  const from = (state.drive.at! - START) / 1000 + 1;
  return drive(
    state,
    Array.from({ length: seconds }, (_, i) =>
      fixAt(from + i, at, { aside: 60 + i * 5, heading: 200 }),
    ),
  );
};

describe("a drive from the beginning to the end", () => {
  it("waits for the phone, gets on the way, and arrives", () => {
    let state = start();
    expect(stateOf(state)).toBe("waiting");
    state = guide(state, {
      type: "fix",
      fix: { ...fixAt(1, 0), lat: -6.1754, lng: 106.8272, speed: 0 },
    });
    expect(stateOf(state)).toBe("joining");
    state = drive(state, cruise(0, 200, { since: 10 }));
    expect(stateOf(state)).toBe("driving");
    state = drive(state, cruise(200, TRACK.total, { since: 60 }));
    expect(stateOf(state)).toBe("arrived");
    expect(state.say?.kind).toBe("arrived");
  });

  it("gives every sentence once: the same position again says nothing new", () => {
    const fixes = cruise(0, 60);
    const state = drive(start(), fixes);
    expect(guide(state, { type: "fix", fix: fixes[fixes.length - 1] }).say).toBe(state.say);
  });

  it("shows the car on the road, not where the phone puts it", () => {
    const state = drive(start(), cruise(at, at + 50).map((fix) => ({ ...fix })));
    const wobbly = guide(
      { ...state, drive: { ...state.drive, joined: true, metres: at + 50 } },
      { type: "fix", fix: fixAt(100, at + 60, { aside: 20 }) },
    );
    const road = fixAt(100, at + 60);
    expect(wobbly.car!.lat).toBeCloseTo(road.lat, 5);
    expect(wobbly.car!.lng).toBeCloseTo(road.lng, 5);
  });
});

describe("a phone that says nothing for a while", () => {
  it("is waited for, and followed again after that", () => {
    let state = drive(start(), cruise(0, 100));
    state = guide(state, { type: "quiet" });
    expect(stateOf(state)).toBe("waiting");
    expect(state.say).toBeNull();
    state = drive(state, cruise(400, 420, { since: 45 }));
    expect(stateOf(state)).toBe("driving");
  });

  it("is waited for as well when it does not know at all where it is", () => {
    let state = guide(drive(start(), cruise(0, 100)), { type: "quiet" });
    state = guide(state, { type: "fix", fix: fixAt(60, 300, { accuracy: 900 }) });
    expect(stateOf(state)).toBe("waiting");
  });
});

// Something is heard of the phone, but nothing that says where on the way the car is.
describe("a phone that is not sure enough for long", () => {
  it("is waited for, instead of showing a turn that may be behind the car", () => {
    let state = drive(start(), cruise(at - 100, at));
    const unsure = (seconds: number, since: number) =>
      drive(
        state,
        Array.from({ length: seconds }, (_, i) =>
          fixAt(since + i, at + i * 10, { aside: 90, accuracy: 70 }),
        ),
      );
    expect(stateOf(unsure(9, 11))).toBe("driving");
    state = unsure(12, 11);
    expect(state.ask).toBeNull();
    expect(stateOf(state)).toBe("waiting");
    expect(stateOf(drive(state, cruise(at + 130, at + 140, { since: 24 })))).toBe("driving");
  });

  // "Approximate location" on Android, and on an iPhone without "Precise Location".
  it("is told apart from one that says nothing", () => {
    const rough = fixAt(1, 0, { accuracy: 2000 });
    let state = guide(start(), { type: "fix", fix: rough });
    // The first position is often a rough one.
    expect(state.isRough).toBe(false);
    state = guide(state, { type: "quiet" });
    expect(state.isRough).toBe(false);
    state = guide(state, { type: "fix", fix: { ...rough, at: rough.at + 11_000 } });
    expect(state.isRough).toBe(true);
    expect(stateOf(state)).toBe("waiting");
    expect(drive(state, cruise(0, 10, { since: 20 })).isRough).toBe(false);
  });
});

describe("a car that leaves the way", () => {
  it("asks for another one from where it is, with the way that it goes", () => {
    const before = leave(4);
    expect(before.ask).toBeNull();
    const state = leave(8);
    expect(stateOf(state)).toBe("away");
    expect(state.isAsking).toBe(true);
    expect(state.ask).toMatchObject({ heading: 200 });
    expect(state.say?.kind).toBe("asking");
    // It keeps asking only once, however long the answer takes.
    expect(leave(20, state).ask).toBe(state.ask);
  });

  it("follows the new one when it is there", () => {
    const asking = leave(8);
    const found = guide(asking, { type: "found", ask: asking.ask!, directions: DIRECTIONS });
    expect(found).toMatchObject({ isAsking: false, say: { kind: "found" } });
    expect(found.drive).toMatchObject({ joined: false, metres: 0, next: 1 });
    expect(stateOf(found)).toBe("joining");
  });

  // It waits at a red light when the answer comes.
  it("follows the new one also when it stands still by then", () => {
    let state = leave(8);
    const { ask } = state;
    const from = (state.drive.at! - START) / 1000 + 1;
    state = drive(
      state,
      Array.from({ length: 5 }, (_, i) => fixAt(from + i, at, { aside: 100, speed: 0 })),
    );
    expect(stateOf(state)).toBe("away");
    state = guide(state, { type: "found", ask: ask!, directions: DIRECTIONS });
    expect(state.say?.kind).toBe("found");
  });

  it("does not follow it by driving back the way it came", () => {
    let state = drive(start(), cruise(0, 5000, { speed: 40 }));
    const times: number[] = [];
    const since = (state.drive.at! - START) / 1000 + 1;
    for (let i = 0; i < 400; i += 1) {
      const fix = fixAt(since + i, 5000 - i * 10);
      state = guide(state, { type: "fix", fix: { ...fix, heading: (fix.heading! + 180) % 360 } });
      if (state.isAsking) {
        times.push(i);
        state = guide(state, { type: "failed", ask: state.ask! });
      }
    }
    expect(times).toHaveLength(3);
    expect(state.rerouting.gaveUp).toBe(true);
  });

  it("does not take an answer to an earlier question", () => {
    const asking = leave(8);
    const late = guide(asking, {
      type: "found",
      ask: { ...asking.ask! },
      directions: { ...DIRECTIONS, km: 1 },
    });
    expect(late).toBe(asking);
  });

  it("waits longer each time, and gives up after three times without an answer", () => {
    let state = leave(8);
    const times: number[] = [];
    for (let i = 0; i < 400; i += 1) {
      if (state.isAsking) {
        times.push(Math.round((state.rerouting.askedAt - START) / 1000));
        state = guide(state, { type: "failed", ask: state.ask! });
      }
      state = leave(1, state);
    }
    expect(times).toHaveLength(3);
    expect(times[1] - times[0]).toBe(60);
    expect(times[2] - times[1]).toBe(120);
    expect(state.rerouting.gaveUp).toBe(true);
    expect(stateOf(state)).toBe("away");

    // The button.
    const again = guide(state, { type: "again" });
    expect(again.isAsking).toBe(true);
    expect(again.ask).not.toBe(state.ask);
  });

  it("needs no other one when it is back on the way before the answer", () => {
    const asking = leave(8);
    const from = (asking.drive.at! - START) / 1000 + 1;
    const back = drive(asking, cruise(at, at + 100, { since: from }));
    expect(stateOf(back)).toBe("driving");
    const late = guide(back, { type: "found", ask: asking.ask!, directions: DIRECTIONS });
    expect(late.directions).toBe(back.directions);
    expect(late.drive).toBe(back.drive);
    expect(late.isAsking).toBe(false);
  });
});

describe("a way that was asked for somewhere else", () => {
  const elsewhere = (i: number, speed: number, metres = 0) => ({
    ...fixAt(i, 0),
    lat: FROM.lat + 0.01 + metres / 111_195,
    lng: FROM.lng,
    heading: 0,
    speed,
  });

  // Ended, driven on for ten minutes, and started again.
  it("is asked for again, also by a car that stands still", () => {
    const state = Array.from({ length: 40 }, (_, i) => i).reduce(
      (now, i) => guide(now, { type: "fix", fix: elsewhere(i, 0) }),
      start(),
    );
    expect(state.ask?.from).toMatchObject({ lat: FROM.lat + 0.01 });
  });

  // Out of the car park at the other side, and on along a street next to the way.
  it("does not stay on its way to the beginning for ever", () => {
    const beside = Array.from({ length: 60 }, (_, i) => fixAt(i, 200 + i * 10, { aside: 80 }));
    expect(drive(start(), beside).ask).not.toBeNull();
  });
});

// Whoever stands still in a car park may have the phone a street away.
it("does not ask for a car that is not on the way yet", () => {
  const state = Array.from({ length: 60 }, (_, i) => i).reduce(
    (now, i) =>
      guide(now, {
        type: "fix",
        fix: { ...fixAt(i, 0), lat: -6.1754, lng: 106.8272, speed: 0 },
      }),
    start(),
  );
  expect(state.ask).toBeNull();
  expect(stateOf(state)).toBe("joining");
});
