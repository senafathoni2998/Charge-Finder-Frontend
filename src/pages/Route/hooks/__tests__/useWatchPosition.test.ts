import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useWatchPosition } from "../useWatchPosition";

let watch: ReturnType<typeof vi.fn>;
let clear: ReturnType<typeof vi.fn>;
const setGeolocation = (value: unknown) =>
  Object.defineProperty(navigator, "geolocation", { value, configurable: true, writable: true });

beforeEach(() => {
  let count = 0;
  watch = vi.fn(() => (count += 1));
  clear = vi.fn();
  setGeolocation({ watchPosition: watch, clearWatch: clear });
});
afterEach(() => setGeolocation(undefined));

const show = (state: "visible" | "hidden") => {
  Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
};

const position = (coords: Record<string, unknown> = {}, timestamp = 5000) => ({
  timestamp,
  coords: { latitude: -6.2, longitude: 106.8, accuracy: 8, speed: 9, heading: 120, ...coords },
});

describe("useWatchPosition", () => {
  it("passes on where the phone is, how fast and which way", () => {
    const onFix = vi.fn();
    renderHook(() => useWatchPosition(true, onFix));
    act(() => watch.mock.calls[0][0](position()));
    expect(onFix).toHaveBeenCalledWith({
      lat: -6.2,
      lng: 106.8,
      accuracy: 8,
      speed: 9,
      heading: 120,
      at: 5000,
    });
    expect(watch.mock.calls[0][2]).toMatchObject({ enableHighAccuracy: true });
  });

  // Browsers write "not known" in three ways.
  it.each([null, NaN, undefined])("takes a speed and heading of %s as not known", (value) => {
    const onFix = vi.fn();
    renderHook(() => useWatchPosition(true, onFix));
    act(() => watch.mock.calls[0][0](position({ speed: value, heading: value })));
    expect(onFix.mock.calls[0][0]).toMatchObject({ speed: null, heading: null });
  });

  it("asks for nothing until it is needed, and stops when it is not any more", () => {
    const { rerender, unmount } = renderHook(({ on }) => useWatchPosition(on, vi.fn()), {
      initialProps: { on: false },
    });
    expect(watch).not.toHaveBeenCalled();
    rerender({ on: true });
    expect(watch).toHaveBeenCalledTimes(1);
    rerender({ on: false });
    expect(clear).toHaveBeenCalledWith(1);
    rerender({ on: true });
    unmount();
    expect(clear).toHaveBeenLastCalledWith(2);
  });

  // Safari sends nothing any more after the phone was locked.
  it("starts over when somebody comes back to the app", () => {
    renderHook(() => useWatchPosition(true, vi.fn()));
    show("hidden");
    expect(watch).toHaveBeenCalledTimes(1);
    show("visible");
    expect(clear).toHaveBeenCalledWith(1);
    expect(watch).toHaveBeenCalledTimes(2);
  });

  // An iPhone can begin with where it was before it was locked.
  describe("after the phone was locked", () => {
    const received = (now: number, timestamp: number, onFix: ReturnType<typeof vi.fn>) => {
      vi.spyOn(Date, "now").mockReturnValue(now);
      onFix.mockClear();
      const calls = watch.mock.calls;
      act(() => calls[calls.length - 1][0](position({}, timestamp)));
      return onFix.mock.calls.length;
    };
    afterEach(() => vi.restoreAllMocks());

    it("does not pass on where it was before that", () => {
      const onFix = vi.fn();
      renderHook(() => useWatchPosition(true, onFix));
      expect(received(100_000, 99_900, onFix)).toBe(1);
      show("hidden");
      show("visible");
      expect(received(400_000, 101_000, onFix)).toBe(0);
      expect(received(400_500, 400_400, onFix)).toBe(1);
    });

    // Its clock and that of the satellites do not have to agree.
    it("still listens to a phone whose clock is wrong", () => {
      const onFix = vi.fn();
      renderHook(() => useWatchPosition(true, onFix));
      expect(received(1_000_000, 100_000, onFix)).toBe(1);
      expect(received(1_001_000, 101_000, onFix)).toBe(1);
      expect(received(1_002_000, 102_500, onFix)).toBe(1);
    });

    // Somewhere on the way the phone got the time from the network.
    it("listens again soon when somebody sets the clock", () => {
      const onFix = vi.fn();
      renderHook(() => useWatchPosition(true, onFix));
      expect(received(100_000, 99_900, onFix)).toBe(1);
      const after = [1, 2, 3, 4, 5].map((i) => received(160_000 + i * 1000, 100_000 + i * 1000, onFix));
      expect(after).toEqual([0, 0, 0, 1, 1]);
    });
  });

  it("only calls it a refusal when it is one", () => {
    const { result } = renderHook(() => useWatchPosition(true, vi.fn()));
    const [onPosition, onError] = watch.mock.calls[0];
    // No signal, and too slow.
    act(() => onError({ code: 2 }));
    act(() => onError({ code: 3 }));
    expect(result.current).toBe(false);
    act(() => onError({ code: 1 }));
    expect(result.current).toBe(true);
    act(() => onPosition(position()));
    expect(result.current).toBe(false);
  });

  it("does without in a browser that has no location", () => {
    setGeolocation(undefined);
    const { result } = renderHook(() => useWatchPosition(true, vi.fn()));
    expect(result.current).toBe(true);
  });
});
