import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { deleteTrip, fetchMyTrips, planTrip, saveTrip } from "../../../../api/trips";
import { useTripPlanner } from "../useTripPlanner";

vi.mock("../../../../api/trips", () => ({
  planTrip: vi.fn(),
  saveTrip: vi.fn(),
  fetchMyTrips: vi.fn(),
  deleteTrip: vi.fn(),
}));

const input = { origin: { lat: 1, lng: 2 }, destination: { lat: 3, lng: 4 } };
const other = { ...input, destination: { lat: 5, lng: 6 } };
const plan = (totalStops: number) => ({ ok: true, plan: { feasible: true, totalStops } }) as any;

const setup = async () => {
  const { result } = renderHook(() => useTripPlanner());
  await waitFor(() => expect(result.current.savedTrips).not.toBeNull());
  return result;
};

describe("useTripPlanner", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(fetchMyTrips).mockResolvedValue({ ok: true, trips: [] });
  });

  it("plans a trip", async () => {
    vi.mocked(planTrip).mockResolvedValue(plan(2));
    const planner = await setup();
    await act(() => planner.current.runPlan(input));
    expect(planner.current.plan).toEqual({ feasible: true, totalStops: 2 });
    expect(planner.current.planError).toBeNull();
  });

  it("says why there is no plan", async () => {
    vi.mocked(planTrip).mockResolvedValue({ ok: false, plan: null, error: "nope" });
    const planner = await setup();
    await act(() => planner.current.runPlan(input));
    expect(planner.current.plan).toBeNull();
    expect(planner.current.planError).toBe("nope");
  });

  it("drops the plan once it no longer matches what was asked", async () => {
    vi.mocked(planTrip).mockResolvedValue(plan(2));
    const planner = await setup();
    await act(() => planner.current.runPlan(input));
    act(() => planner.current.clear());
    expect(planner.current.plan).toBeNull();
  });

  it("ignores an answer that arrives after the question changed", async () => {
    let answer: (value: any) => void = () => {};
    vi.mocked(planTrip).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const planner = await setup();
    let running: Promise<void>;
    act(() => void (running = planner.current.runPlan(input)));
    expect(planner.current.planning).toBe(true);
    act(() => planner.current.clear());
    expect(planner.current.planning).toBe(false);
    await act(async () => {
      answer(plan(2));
      await running;
    });
    expect(planner.current.plan).toBeNull();
  });

  // It used to save whatever was in the form by then: another trip than the one shown.
  it("saves the trip that is on screen", async () => {
    vi.mocked(planTrip).mockResolvedValue(plan(2));
    vi.mocked(saveTrip).mockResolvedValue({ ok: true, trip: { id: "new" }, plan: null } as any);
    const planner = await setup();
    await act(() => planner.current.runPlan(other));
    vi.mocked(fetchMyTrips).mockResolvedValue({ ok: true, trips: [{ id: "new" }] as any });

    await act(() => planner.current.save("Weekend"));

    expect(saveTrip).toHaveBeenCalledWith({ ...other, name: "Weekend" });
    expect(planner.current.saveState).toEqual({ saving: false, saved: true, error: null });
    expect(planner.current.savedTrips).toEqual([{ id: "new" }]);
  });

  it("says why a trip was not saved", async () => {
    vi.mocked(planTrip).mockResolvedValue(plan(2));
    vi.mocked(saveTrip).mockResolvedValue({ ok: false, trip: null, plan: null, error: "full" });
    const planner = await setup();
    await act(() => planner.current.runPlan(input));
    await act(() => planner.current.save(""));
    expect(planner.current.saveState).toEqual({ saving: false, saved: false, error: "full" });
  });

  it("deletes a saved trip, or says why it could not", async () => {
    vi.mocked(fetchMyTrips).mockResolvedValue({ ok: true, trips: [{ id: "t1" }] as any });
    vi.mocked(deleteTrip).mockResolvedValueOnce({ ok: false, error: "busy" });
    const planner = await setup();

    let problem: string | null = null;
    await act(async () => void (problem = await planner.current.remove("t1")));
    expect(problem).toBe("busy");

    vi.mocked(deleteTrip).mockResolvedValueOnce({ ok: true });
    vi.mocked(fetchMyTrips).mockResolvedValue({ ok: true, trips: [] });
    await act(async () => void (problem = await planner.current.remove("t1")));
    expect(problem).toBeNull();
    expect(planner.current.savedTrips).toEqual([]);
  });

  // An empty list and a failed one used to look the same.
  it("says so when the saved trips cannot be loaded", async () => {
    vi.mocked(fetchMyTrips).mockResolvedValue({ ok: false, trips: [], error: "down" });
    const { result } = renderHook(() => useTripPlanner());
    await waitFor(() => expect(result.current.savedError).toBe("down"));
    expect(result.current.savedTrips).toBeNull();
  });
});
