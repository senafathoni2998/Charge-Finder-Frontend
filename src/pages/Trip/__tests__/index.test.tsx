import { configureStore } from "@reduxjs/toolkit";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { reverseGeocode, searchPlaces } from "../../../api/geocode";
import { fetchMyTrips, planTrip, saveTrip } from "../../../api/trips";
import authReducer, { type AuthState } from "../../../features/auth/authSlice";
import TripPlannerPage from "../index";

vi.mock("../../../api/geocode", () => ({ reverseGeocode: vi.fn(), searchPlaces: vi.fn() }));
vi.mock("../../../api/trips", async (original) => ({
  ...(await original<typeof import("../../../api/trips")>()),
  planTrip: vi.fn(),
  saveTrip: vi.fn(),
  fetchMyTrips: vi.fn(),
}));
vi.mock("../../../api/vehicles", () => ({
  fetchMyVehicles: vi.fn(async () => ({ ok: false, vehicles: [], error: "offline" })),
}));

let map: any;
vi.mock("../components/TripMap", () => ({
  default: (props: any) => {
    map = props;
    return <div />;
  },
}));

let locate: (position: any) => void;
let refuse: (error: any) => void;

const JAKARTA = { lat: -6.2, lng: 106.8, label: "Jakarta, Indonesia" };
const BANDUNG = { lat: -6.9, lng: 107.6, label: "Kota Bandung, Jawa Barat, Indonesia" };
const CAR = {
  id: "c1",
  name: "Tesla",
  connectorTypes: ["CCS2"],
  minKW: 11,
  batteryCapacity: 75,
  batteryPercent: 60,
};
const PLAN = {
  feasible: true,
  origin: JAKARTA,
  destination: BANDUNG,
  params: { startBatteryPercent: 60 },
  totalDistanceKm: 116,
  totalStops: 0,
  stops: [],
  legs: [{ distanceKm: 116, arrivalBatteryPercent: 32 }],
};

const show = async () => {
  const store = configureStore({
    reducer: { auth: authReducer },
    preloadedState: {
      auth: {
        ...authReducer(undefined, { type: "init" }),
        isAuthenticated: true,
        cars: [CAR],
        activeCarId: "c1",
      } as AuthState,
    },
  });
  render(
    <Provider store={store}>
      <MemoryRouter>
        <TripPlannerPage />
      </MemoryRouter>
    </Provider>,
  );
  await act(async () => {});
};

const choose = async (label: string, place: typeof JAKARTA) => {
  vi.mocked(searchPlaces).mockResolvedValueOnce({ ok: true, places: [place] });
  const field = screen.getByRole("textbox", { name: label });
  act(() => field.focus());
  fireEvent.change(field, { target: { value: "x" } });
  await act(async () => void fireEvent.keyDown(field, { key: "Enter" }));
  fireEvent.click(await screen.findByRole("button", { name: new RegExp(place.label.split(",")[0]) }));
};
const plan = () => act(async () => void fireEvent.click(screen.getByRole("button", { name: "Plan trip" })));
const result = () => screen.queryByRole("heading", { name: "You get there without charging" });

describe("TripPlannerPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(fetchMyTrips).mockResolvedValue({ ok: true, trips: [] });
    vi.mocked(planTrip).mockResolvedValue({ ok: true, plan: PLAN as any });
    vi.mocked(reverseGeocode).mockResolvedValue({ ok: false, address: null });
    vi.stubGlobal("navigator", {
      ...navigator,
      geolocation: {
        getCurrentPosition: (ok: any, fail: any) => {
          locate = ok;
          refuse = fail;
        },
      },
    });
  });

  it("plans a trip between two places, with the car in use", async () => {
    await show();
    await choose("From", JAKARTA);
    await choose("To", BANDUNG);
    await plan();

    expect(planTrip).toHaveBeenCalledWith(
      expect.objectContaining({
        origin: JAKARTA,
        destination: BANDUNG,
        vehicleId: "c1",
        startBatteryPercent: 60,
      }),
    );
    expect(result()).toBeInTheDocument();
  });

  it("asks for what is missing first, and stops asking once it is there", async () => {
    await show();
    await plan();
    expect(planTrip).not.toHaveBeenCalled();
    // On a phone it is off the screen by the time somebody gets to the button.
    expect(screen.getByRole("textbox", { name: "From" })).toHaveFocus();
    expect(screen.getByText("Choose where you start.")).toBeInTheDocument();
    await choose("From", JAKARTA);
    expect(screen.queryByText("Choose where you start.")).not.toBeInTheDocument();
    expect(screen.getByText("Choose where you are going.")).toBeInTheDocument();
  });

  it("does not leave an old plan next to a changed form", async () => {
    await show();
    await choose("From", JAKARTA);
    await choose("To", BANDUNG);
    await plan();
    fireEvent.change(screen.getByLabelText("Battery when leaving (%)"), { target: { value: "20" } });
    expect(result()).not.toBeInTheDocument();
  });

  // Somebody charges at the first stop for an hour, and the phone forgets the page.
  describe("when somebody comes back later", () => {
    const planned = async () => {
      await show();
      await choose("From", JAKARTA);
      await choose("To", BANDUNG);
      await plan();
      cleanup();
    };

    it("still has the last plan, and what it was made of", async () => {
      await planned();
      await show();
      expect(result()).toBeInTheDocument();
      expect(screen.getByRole("textbox", { name: "To" })).toHaveValue("Kota Bandung, Jawa Barat");
      expect(planTrip).toHaveBeenCalledTimes(1);
    });

    it("can save it as well", async () => {
      vi.mocked(saveTrip).mockResolvedValue({ ok: true, trip: {} as any, plan: PLAN as any });
      await planned();
      await show();
      await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Save trip" })));
      expect(saveTrip).toHaveBeenCalledWith(expect.objectContaining({ destination: BANDUNG }));
    });

    it("has forgotten it after a day", async () => {
      await planned();
      const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 24 * 60 * 60_000 + 1);
      await show();
      clock.mockRestore();
      expect(result()).not.toBeInTheDocument();
      expect(screen.getByRole("textbox", { name: "To" })).toHaveValue("");
    });

    it("counts that day from when it was planned, not from when somebody last looked", async () => {
      await planned();
      const now = Date.now();
      const clock = vi.spyOn(Date, "now").mockReturnValue(now + 20 * 60 * 60_000);
      await show();
      expect(result()).toBeInTheDocument();
      cleanup();
      clock.mockReturnValue(now + 25 * 60 * 60_000);
      await show();
      clock.mockRestore();
      expect(result()).not.toBeInTheDocument();
    });

    it("does not bring back one that was changed", async () => {
      await show();
      await choose("From", JAKARTA);
      await choose("To", BANDUNG);
      await plan();
      fireEvent.change(screen.getByLabelText("Battery when leaving (%)"), { target: { value: "20" } });
      cleanup();
      await show();
      expect(result()).not.toBeInTheDocument();
    });

    it.each(["", "{", "[]", '{"at":1}', "null"])("does without when it reads %j", async (kept) => {
      localStorage.setItem("cf_last_trip", kept);
      await show();
      expect(result()).not.toBeInTheDocument();
    });
  });

  it("saves the trip on screen", async () => {
    vi.mocked(saveTrip).mockResolvedValue({ ok: true, trip: null, plan: null });
    await show();
    await choose("From", JAKARTA);
    await choose("To", BANDUNG);
    await plan();
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Save trip" })));
    expect(saveTrip).toHaveBeenCalledWith({ ...vi.mocked(planTrip).mock.calls[0][0], name: "" });
    expect(screen.getByText("Trip saved.")).toBeInTheDocument();
  });

  it("takes both ends from the map, and names them", async () => {
    vi.mocked(reverseGeocode).mockResolvedValueOnce({ ok: true, address: "Monas, Gambir, Jakarta" });
    await show();
    expect(map.placing).toBe("origin");
    await act(async () => map.onPick(-6.17, 106.82));
    expect(screen.getByRole("textbox", { name: "From" })).toHaveValue("Monas, Gambir");
    expect(map.placing).toBe("destination");
    await act(async () => map.onPick(-6.9, 107.6));
    expect(screen.getByRole("textbox", { name: "To" })).toHaveValue("-6.9000, 107.6000");
    expect(map.placing).toBeNull();
  });

  it("moves one end when asked to", async () => {
    await show();
    await choose("From", JAKARTA);
    await choose("To", BANDUNG);
    fireEvent.click(screen.getAllByRole("button", { name: "Pick on the map" })[0]);
    expect(map.placing).toBe("origin");
    await act(async () => map.onPick(1, 2));
    expect(map.origin).toMatchObject({ lat: 1, lng: 2 });
    expect(map.destination).toEqual(BANDUNG);
  });

  it("starts from where the person is", async () => {
    await show();
    fireEvent.click(screen.getByRole("button", { name: "My location" }));
    await act(async () => locate({ coords: { latitude: -6.3, longitude: 106.9 } }));
    expect(screen.getByRole("textbox", { name: "From" })).toHaveValue("-6.3000, 106.9000");
  });

  it("says when the location cannot be read", async () => {
    await show();
    fireEvent.click(screen.getByRole("button", { name: "My location" }));
    await act(async () => refuse({ code: 1, message: "User denied Geolocation" }));
    expect(screen.getByText(/Check that this site is allowed to use it/)).toBeInTheDocument();
  });

  // It was only said to people who had not chosen a start yet.
  it("says so as well when there is a start already", async () => {
    await show();
    await choose("From", JAKARTA);
    fireEvent.click(screen.getByRole("button", { name: "My location" }));
    await act(async () => refuse({ code: 1 }));
    expect(screen.getByRole("alert")).toHaveTextContent(/allowed to use it/);
    await act(async () => map.onPick(-6.9, 107.6)); // the destination
    expect(screen.getByRole("alert")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "From" }), { target: { value: "Bogor" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps the start that was chosen while the location was looked up", async () => {
    await show();
    fireEvent.click(screen.getByRole("button", { name: "My location" }));
    await choose("From", JAKARTA);
    await act(async () => locate({ coords: { latitude: -6.3, longitude: 106.9 } }));
    expect(map.origin).toEqual(JAKARTA);
  });

  const SAVED = {
    id: "t1",
    name: "Weekend",
    origin: JAKARTA,
    destination: BANDUNG,
    vehicle: "gone",
    fullRangeKm: 300,
    startBatteryPercent: 90,
    allowedConnectorTypes: [],
    totalStops: 0,
  } as any;

  // The list is at the bottom of the page. Up in the form it said what was missing.
  it("goes to what is missing when a saved trip cannot be planned", async () => {
    vi.mocked(fetchMyTrips).mockResolvedValue({ ok: true, trips: [{ ...SAVED, fullRangeKm: null }] });
    await show();
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Open" })));
    expect(planTrip).not.toHaveBeenCalled();
    expect(screen.getByRole("spinbutton", { name: /Range on a full battery/ })).toHaveFocus();
  });

  it("opens a saved trip with its plan", async () => {
    vi.mocked(fetchMyTrips).mockResolvedValue({ ok: true, trips: [SAVED] });
    await show();
    const saved = screen.getByText("Weekend").closest("li")!;
    await act(async () => void fireEvent.click(within(saved).getByRole("button", { name: "Open" })));
    expect(planTrip).toHaveBeenCalledWith(
      expect.objectContaining({ origin: JAKARTA, destination: BANDUNG, rangeKm: 300, startBatteryPercent: 90 }),
    );
    expect(planTrip).toHaveBeenCalledWith(expect.not.objectContaining({ vehicleId: expect.anything() }));
    await waitFor(() => expect(result()).toBeInTheDocument());
  });
});
