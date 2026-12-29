import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  fetchWatch: vi.fn(),
  startWatch: vi.fn(),
  stopWatch: vi.fn(),
  turnOnPush: vi.fn(),
}));
vi.mock("../../../../api/push", () => api);
vi.mock("../../../../utils/push", () => api);

import PortWatch from "../PortWatch";

// Today at 23.40, or tomorrow when that is over.
const UNTIL = (() => {
  const at = new Date();
  at.setHours(23, 40, 0, 0);
  if (at.getTime() < Date.now()) at.setDate(at.getDate() + 1);
  return at.toISOString();
})();
const show = async (watch: object) => {
  api.fetchWatch.mockResolvedValue({ ok: true, ...watch });
  const view = render(<PortWatch stationId="s1" carId="v1" />);
  await act(async () => {});
  return view;
};
const tap = async (name: string) => {
  fireEvent.click(screen.getByRole("button", { name }));
  await act(async () => {});
};

describe("PortWatch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.turnOnPush.mockResolvedValue("on");
    api.startWatch.mockResolvedValue({ ok: true, until: UNTIL });
    api.stopWatch.mockResolvedValue({ ok: true });
  });

  it("offers to say when a port is free, and says until when", async () => {
    await show({ available: true, until: null });
    await tap("Tell me when a port is free");
    expect(api.startWatch).toHaveBeenCalledWith("s1", "v1");
    expect(screen.getByText(/^You'll hear until 11:40\sPM/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tell me when a port is free" })).not.toBeInTheDocument();
  });

  // Half a minute, the first time ever in a browser. The button did nothing that long.
  it("says that it is busy", async () => {
    let finish = (_state: string) => {};
    api.turnOnPush.mockImplementation((say: (progress: string) => void) => {
      say("connecting");
      return new Promise((resolve) => {
        finish = resolve;
      });
    });
    await show({ available: true, until: null });
    await tap("Tell me when a port is free");
    expect(screen.getByRole("status")).toHaveTextContent(/^Getting notifications ready/);

    let accept = (_answer: object) => {};
    api.startWatch.mockReturnValue(
      new Promise((resolve) => {
        accept = resolve;
      }),
    );
    await act(async () => finish("on"));
    // Not empty in between, while the server still has to answer.
    expect(screen.getByRole("status")).toHaveTextContent(/^Getting notifications ready/);
    await act(async () => accept({ ok: true, until: UNTIL }));
    expect(screen.getByRole("status")).toHaveTextContent(/^You'll hear until/);
  });

  it("is not busy any more when that did not work", async () => {
    api.turnOnPush.mockImplementation(async (say: (progress: string) => void) => {
      say("asking");
      return "denied";
    });
    await show({ available: true, until: null });
    await tap("Tell me when a port is free");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("still knows that somebody asked for it", async () => {
    await show({ available: true, until: UNTIL });
    expect(screen.getByText(/^You'll hear until/)).toBeInTheDocument();
    await tap("Never mind");
    expect(api.stopWatch).toHaveBeenCalledWith("s1");
    expect(screen.getByRole("button", { name: "Tell me when a port is free" })).toBeInTheDocument();
  });

  // The keyboard would start at the top of the page again.
  it("keeps the focus where it was", async () => {
    await show({ available: true, until: null });
    const button = screen.getByRole("button", { name: "Tell me when a port is free" });
    button.focus();
    await tap("Tell me when a port is free");
    expect(screen.getByRole("button", { name: "Never mind" })).toHaveFocus();
  });

  it("is over once its time has passed", async () => {
    vi.useFakeTimers();
    await show({ available: true, until: new Date(Date.now() + 60_000).toISOString() });
    expect(screen.getByRole("button", { name: "Never mind" })).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(61_000));
    expect(screen.getByRole("button", { name: "Tell me when a port is free" })).toBeInTheDocument();
    vi.useRealTimers();
  });

  it("is not there when the server sends no notifications", async () => {
    const { container } = await show({ available: false, until: null });
    expect(container).toBeEmptyDOMElement();
  });

  it.each([
    ["denied", /blocked for this site/],
    ["needsInstall", /add the app to your Home Screen/],
    ["unsupported", /can't show notifications/],
    ["failed", /didn't work/],
  ])("says what is in the way: %s", async (state, text) => {
    api.turnOnPush.mockResolvedValue(state);
    await show({ available: true, until: null });
    await tap("Tell me when a port is free");
    expect(screen.getByRole("alert")).toHaveTextContent(text);
    expect(api.startWatch).not.toHaveBeenCalled();
  });

  it("says why the server refused", async () => {
    api.startWatch.mockResolvedValue({ ok: false, error: "No connection." });
    await show({ available: true, until: null });
    await tap("Tell me when a port is free");
    expect(screen.getByRole("alert")).toHaveTextContent("No connection.");
  });
});
