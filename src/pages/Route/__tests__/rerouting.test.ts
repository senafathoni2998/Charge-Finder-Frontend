import { describe, expect, it } from "vitest";
import { asked, follows, newlyAsked, mayAsk, refused, whenToAsk } from "../rerouting";

const seconds = (value: number) => value * 1000;

/** A car that never finds the way again. Says when it asked, in seconds. */
const askAllTheTime = (until: number) => {
  let state = newlyAsked(0);
  const times: number[] = [];
  for (let now = 0; now <= until; now += 1) {
    if (!mayAsk(state, seconds(now))) continue;
    times.push(now);
    state = asked(state, seconds(now));
  }
  return times;
};

describe("a car that keeps leaving the way", () => {
  it("asks after half a minute, one more, and then every two minutes", () => {
    expect(askAllTheTime(600)).toEqual([30, 90, 210, 330, 450, 570]);
  });

  // The server lets one person ask ten times in five minutes.
  it("asks four times in five minutes, with the way it began with", () => {
    expect(1 + askAllTheTime(300).length).toBe(4);
  });
});

it("can ask after half a minute again once it followed the way for a minute", () => {
  let state = asked(newlyAsked(0), seconds(30));
  expect(whenToAsk(state)).toBe(seconds(90));

  state = follows(state, seconds(40));
  state = follows(state, seconds(99));
  expect(whenToAsk(state)).toBe(seconds(90));
  state = follows(state, seconds(100));
  expect(whenToAsk(asked(state, seconds(100)))).toBe(seconds(160));
  expect(whenToAsk(state)).toBe(seconds(60));
});

it("does not count a minute that was not in one piece", () => {
  let state = follows(asked(newlyAsked(0), seconds(30)), seconds(40));
  state = follows(state, null);
  state = follows(state, seconds(90));
  state = follows(state, seconds(110));
  expect(whenToAsk(state)).toBe(seconds(90));
});

describe("when nobody answers", () => {
  it("gives up after three times, until somebody presses the button", () => {
    let state = newlyAsked(0);
    for (const now of [30, 90, 210]) {
      expect(mayAsk(state, seconds(now))).toBe(true);
      state = refused(asked(state, seconds(now)));
    }
    expect(state.gaveUp).toBe(true);
    expect(mayAsk(state, seconds(10_000))).toBe(false);
  });

  it("starts counting again after an answer, or once the car is back on the way", () => {
    const twice = refused(refused(newlyAsked(0)));
    expect(refused(twice).gaveUp).toBe(true);
    expect(refused(follows(twice, seconds(1))).gaveUp).toBe(false);
    expect(newlyAsked(seconds(5)).failures).toBe(0);
  });
});
