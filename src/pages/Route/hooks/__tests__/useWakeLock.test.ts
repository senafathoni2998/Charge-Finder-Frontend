import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useWakeLock } from "../useWakeLock";

type Lock = EventTarget & { release: ReturnType<typeof vi.fn> };
let locks: Lock[];
let request: ReturnType<typeof vi.fn>;
const setWakeLock = (value: unknown) =>
  Object.defineProperty(navigator, "wakeLock", { value, configurable: true, writable: true });
const show = (state: "visible" | "hidden") => {
  Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
};

beforeEach(() => {
  locks = [];
  request = vi.fn(async () => {
    const lock = Object.assign(new EventTarget(), { release: vi.fn(async () => {}) }) as Lock;
    locks.push(lock);
    return lock;
  });
  setWakeLock({ request });
  show("visible");
});
afterEach(() => setWakeLock(undefined));

describe("useWakeLock", () => {
  it("keeps the screen on, and lets go at the end", async () => {
    const { result, unmount } = renderHook(() => useWakeLock(true));
    await waitFor(() => expect(result.current).toBe(true));
    expect(request).toHaveBeenCalledWith("screen");
    unmount();
    expect(locks[0].release).toHaveBeenCalled();
  });

  // The browser lets go by itself as soon as the app is out of sight.
  it("asks again when somebody comes back", async () => {
    const { result } = renderHook(() => useWakeLock(true));
    await waitFor(() => expect(result.current).toBe(true));
    show("hidden");
    act(() => void locks[0].dispatchEvent(new Event("release")));
    expect(result.current).toBe(false);
    show("visible");
    await waitFor(() => expect(result.current).toBe(true));
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("lets go of one that comes after it is over", async () => {
    const { unmount } = renderHook(() => useWakeLock(true));
    unmount();
    await waitFor(() => expect(locks[0].release).toHaveBeenCalled());
  });

  it("says so when the phone cannot do it", async () => {
    request.mockRejectedValue(new DOMException("battery low", "NotAllowedError"));
    const refused = renderHook(() => useWakeLock(true));
    await act(async () => {});
    expect(refused.result.current).toBe(false);
    setWakeLock(undefined);
    expect(renderHook(() => useWakeLock(true)).result.current).toBe(false);
  });

  it("does nothing while it is not needed", () => {
    renderHook(() => useWakeLock(false));
    expect(request).not.toHaveBeenCalled();
  });
});
