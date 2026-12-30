import { configureStore } from "@reduxjs/toolkit";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchDirections } from "../../../api/directions";
import { fetchStationById } from "../../../api/stations";
import authReducer, { type AuthState } from "../../../features/auth/authSlice";
import i18n from "../../../i18n";
import { makeStation } from "../../StationDetail/__tests__/fixtures";
import RoutePage from "../index";
import { DIRECTIONS, TRACK, cruise, fixAt, placeAt } from "./drive";
import type { Fix } from "../guidance";

vi.mock("../../../api/directions", () => ({ fetchDirections: vi.fn() }));
vi.mock("../../../api/stations", () => ({ fetchStationById: vi.fn() }));
vi.mock("../../../api/vehicles", () => ({
  fetchMyVehicles: vi.fn(async () => ({ ok: false, vehicles: [], error: "offline" })),
}));
let map: any;
vi.mock("../components/RouteMap", () => ({
  default: (props: any) => {
    map = props;
    return <div data-testid="map" />;
  },
}));

const HERE = { lat: -6.1754, lng: 106.8272 };
const [lat, lng] = TRACK.points[TRACK.points.length - 1];
const station = makeStation({ id: "s1", name: "SPKLU Blok M", lat, lng });
const { total, turns } = TRACK;

let position: { ok: (value: unknown) => void; fail: (error: unknown) => void } | null;
let watching: ((value: unknown) => void) | null;
let refuseWatch: (error: unknown) => void;
let spoken: string[];

class Utterance {
  text: string;
  constructor(text: string) {
    this.text = text;
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  vi.useFakeTimers({ now: 1_000_000_000, toFake: ["setTimeout", "clearTimeout", "Date"] });
  position = null;
  watching = null;
  spoken = [];
  vi.stubGlobal("SpeechSynthesisUtterance", Utterance);
  vi.stubGlobal(
    "speechSynthesis",
    Object.assign(new EventTarget(), {
      speaking: false,
      pending: false,
      getVoices: () => [{ lang: "en-GB" }, { lang: "id-ID" }],
      speak: ({ text }: Utterance) => spoken.push(text),
      cancel: vi.fn(),
    }),
  );
  vi.stubGlobal("navigator", {
    onLine: true,
    language: "en",
    geolocation: {
      getCurrentPosition: (ok: any, fail: any) => (position = { ok, fail }),
      watchPosition: (ok: any, fail: any) => {
        watching = ok;
        refuseWatch = fail;
        return 1;
      },
      clearWatch: () => (watching = null),
    },
  });
  vi.mocked(fetchStationById).mockResolvedValue({ ok: true, station } as never);
  vi.mocked(fetchDirections).mockResolvedValue({ ok: true, directions: DIRECTIONS });
});
afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  await i18n.changeLanguage("en");
});

let router: ReturnType<typeof createMemoryRouter>;
const settle = () => act(async () => {});
const Elsewhere = () => {
  const { pathname } = useLocation();
  return <p>Went to {pathname}</p>;
};
const CAR = {
  id: "c1",
  name: "Ioniq 5",
  connectorTypes: ["CCS2"],
  minKW: 0,
  batteryCapacity: 72,
  batteryPercent: 60,
};
const show = async ({
  at = "/station/s1/route" as string | { pathname: string; state: unknown },
  car = null as object | null,
} = {}) => {
  const store = configureStore({
    reducer: { auth: authReducer },
    preloadedState: {
      auth: {
        ...authReducer(undefined, { type: "init" }),
        isAuthenticated: car !== null,
        cars: car ? [car] : [],
        activeCarId: car ? "c1" : null,
      } as AuthState,
    },
  });
  router = createMemoryRouter(
    [
      { path: "/station/:id/route", element: <RoutePage /> },
      { path: "/route", element: <RoutePage /> },
      { path: "*", element: <Elsewhere /> },
    ],
    { initialEntries: ["/station/s1", at] },
  );
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
  await settle();
};
const beHere = async () => {
  act(() => position!.ok({ coords: { latitude: HERE.lat, longitude: HERE.lng } }));
  await settle();
};
const ready = async (options?: Parameters<typeof show>[0]) => {
  await show(options);
  await beHere();
};
const button = (name: string) => screen.getByRole("button", { name });
const mapsLink = () => screen.getByRole("link", { name: /^Open in Google Maps/ });

describe("the way to a station", () => {
  it("is asked for from where the person is, and shown with every step", async () => {
    await show();
    expect(screen.getByText("Finding out where you are...")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "SPKLU Blok M" })).toBeInTheDocument();
    await beHere();

    expect(fetchDirections).toHaveBeenCalledTimes(1);
    expect(vi.mocked(fetchDirections).mock.calls[0].slice(0, 2)).toEqual([HERE, { lat, lng }]);
    expect(screen.getByText("11 km, about 31 min")).toBeInTheDocument();
    const steps = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(steps.map((step) => step.textContent)).toEqual(
      DIRECTIONS.steps.map(({ text }) => expect.stringContaining(text)),
    );
    expect(steps[4]).toHaveTextContent("900 m");
    expect(map.track.points).toHaveLength(TRACK.points.length);
    // Not finished: nobody has driven with it yet.
    expect(screen.getByText("Trial")).toBeInTheDocument();
    expect(screen.getByText(/does not count traffic jams/)).toBeInTheDocument();
  });

  it("can always be opened in Google Maps, also while it is not there yet", async () => {
    await show();
    const href = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
    expect(mapsLink()).toHaveAttribute("href", href);
    await beHere();
    expect(mapsLink()).toHaveAttribute("href", href);
  });

  it("says whose work it is, and where a wrong road can be reported", async () => {
    await ready();
    expect(screen.getByRole("link", { name: "OpenStreetMap" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Report it" })).toHaveAttribute(
      "href",
      "https://www.openstreetmap.org/fixthemap",
    );
  });

  it("mentions a toll road and a ferry", async () => {
    vi.mocked(fetchDirections).mockResolvedValue({
      ok: true,
      directions: { ...DIRECTIONS, toll: true, ferry: true },
    });
    await ready();
    expect(screen.getByText("Uses a toll road")).toBeInTheDocument();
    expect(screen.getByText("Uses a ferry")).toBeInTheDocument();
  });

  it("needs to know where the person is, and tries again", async () => {
    await show();
    act(() => position!.fail({ code: 1 }));
    await settle();
    expect(screen.getByRole("alert")).toHaveTextContent("We couldn't get your location.");
    expect(fetchDirections).not.toHaveBeenCalled();
    expect(mapsLink()).toBeInTheDocument();

    fireEvent.click(button("Retry"));
    await settle();
    await beHere();
    expect(screen.getByText("11 km, about 31 min")).toBeInTheDocument();
  });

  it("says why there is none, and leads to Google Maps instead", async () => {
    vi.mocked(fetchDirections).mockResolvedValue({
      ok: false,
      status: 503,
      error: "Directions are not available right now.",
    });
    await ready();
    expect(screen.getByRole("alert")).toHaveTextContent("Directions are not available right now.");
    expect(mapsLink()).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Start" })).not.toBeInTheDocument();
  });

  // The sentences come from the server.
  it("asks again in another language", async () => {
    await ready();
    await act(async () => void (await i18n.changeLanguage("id")));
    await beHere();
    expect(fetchDirections).toHaveBeenCalledTimes(2);
    expect(screen.getByText("11 km, sekitar 31 menit")).toBeInTheDocument();
  });

  it("leaves a station that is not there any more to its own page", async () => {
    vi.mocked(fetchStationById).mockResolvedValue({
      ok: true,
      station: { ...station, source: { id: 1, gone: true } },
    } as never);
    await show();
    expect(screen.getByText("Went to /station/s1")).toBeInTheDocument();
  });

  // The dialog for an almost empty battery works without a connection, and so did its link.
  it("needs no connection for a link to Google Maps when it knows where the station is", async () => {
    vi.mocked(fetchStationById).mockResolvedValue({ ok: false, station: null, error: "offline" } as never);
    vi.mocked(fetchDirections).mockResolvedValue({ ok: false, status: 0, error: "No connection." });
    await ready({
      at: { pathname: "/station/s1/route", state: { to: { lat, lng, name: "SPKLU Blok M" } } },
    });
    expect(screen.getByRole("heading", { level: 1, name: "SPKLU Blok M" })).toBeInTheDocument();
    expect(mapsLink()).toHaveAttribute(
      "href",
      `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
    );
  });

  it("asks once, although the station is loaded as well", async () => {
    await ready({
      at: { pathname: "/station/s1/route", state: { to: { lat, lng, name: "SPKLU Blok M" } } },
    });
    expect(fetchDirections).toHaveBeenCalledTimes(1);
  });

  it("leaves a station that cannot be loaded to its own page as well", async () => {
    vi.mocked(fetchStationById).mockResolvedValue({ ok: false, station: null, notFound: true } as never);
    await show();
    expect(screen.getByText("Went to /station/s1")).toBeInTheDocument();
  });
});

describe("what is left in the battery", () => {
  it("is said when it is known", async () => {
    await ready({ car: CAR });
    // 10.755 km take 1.9 kWh out of 72.
    expect(screen.getByText("Battery on arrival: about 57%.")).toBeInTheDocument();
  });

  it.each([
    [12, /about 9% on arrival/],
    [2, /may not be enough to get there/],
  ])("is a warning when there is not much of it: %i%% now", async (batteryPercent, text) => {
    await ready({ car: { ...CAR, batteryPercent } });
    expect(screen.getByRole("alert")).toHaveTextContent(text);
    expect(screen.getByRole("link", { name: "Plan it with stops" })).toHaveAttribute("href", "/trip");
  });

  it.each([
    ["nobody is signed in", null],
    ["the car has no size", { ...CAR, batteryCapacity: null }],
    ["it is from yesterday", { ...CAR, lastBatteryUpdatedAt: "1970-01-10T00:00:00Z" }],
    ["it is being charged", { ...CAR, chargingStatus: "CHARGING" }],
  ])("is left out when %s", async (_, car) => {
    await ready({ car });
    expect(screen.queryByText(/battery/i)).not.toBeInTheDocument();
  });
});

describe("the way to another place", () => {
  it("takes it from the page before this one", async () => {
    await ready({
      at: { pathname: "/route", state: { to: { lat: -6.9, lng: 107.6, name: "Kota Bandung" } } },
    });
    expect(screen.getByRole("heading", { level: 1, name: "Kota Bandung" })).toBeInTheDocument();
    expect(vi.mocked(fetchDirections).mock.calls[0][1]).toEqual({ lat: -6.9, lng: 107.6 });
    expect(fetchStationById).not.toHaveBeenCalled();
  });

  it.each([null, {}, { to: { lat: "1", lng: 2, name: "x" } }, { to: { lat: 1, lng: 2 } }])(
    "goes to the map when there is none: %j",
    async (state) => {
      await show({ at: { pathname: "/route", state } });
      expect(screen.getByText("Went to /")).toBeInTheDocument();
    },
  );
});

describe("guidance", () => {
  const guide = () => within(screen.getByRole("dialog", { name: "Guidance to SPKLU Blok M" }));
  const start = async (options?: Parameters<typeof show>[0]) => {
    await ready(options);
    fireEvent.click(button("Start"));
  };
  /** A position, and the time that it is by then. */
  const hear = (fix: Fix) =>
    act(() => {
      vi.setSystemTime(fix.at);
      // Nobody listens any more once the car is there.
      watching?.({
        timestamp: fix.at,
        coords: {
          latitude: fix.lat,
          longitude: fix.lng,
          accuracy: fix.accuracy,
          speed: fix.speed,
          heading: fix.heading,
        },
      });
    });
  // The drive starts at 1,000,000 ms, long before this test does.
  const later = (fix: Fix): Fix => ({ ...fix, at: fix.at + 1_000_000_000 });
  const drive = (fixes: Fix[]) => fixes.forEach((fix) => hear(later(fix)));

  it("tells the next turn, how far that is, and how far it still is", async () => {
    await start();
    // An iPhone only speaks when it was just tapped.
    expect(spoken).toEqual([DIRECTIONS.steps[0].now]);
    expect(guide().getByText("Waiting for GPS...")).toBeInTheDocument();

    drive(cruise(0, turns[4].metres + 300));
    expect(guide().getByText(turns[5].text)).toBeInTheDocument();
    expect(guide().getByText(/^5\d0 m$|^6\d0 m$/)).toBeInTheDocument();
    expect(guide().getByText("10 km")).toBeInTheDocument();
    expect(guide().getByText("Time left").nextSibling).toHaveTextContent(/^2\d min$|^3\d min$/);
    expect(spoken).toContain(turns[4].now);
    expect(map.car.lat).toBeCloseTo(placeAt(turns[4].metres + 300).lat, 4);
    expect(map.passed).toBeGreaterThan(turns[4].metres + 280);
  });

  it("shows two turns together that are close to each other", async () => {
    await start();
    drive(cruise(0, 30));
    expect(guide().getByText(`Then: ${turns[2].text}`)).toBeInTheDocument();
  });

  it("warns out loud before a turn, with the distance", async () => {
    await start();
    const at = turns[4].metres;
    drive(cruise(at, turns[5].metres));
    expect(spoken).toContain(`In 250 metres. ${turns[5].early}`);
    expect(spoken).toContain(turns[5].now);
  });

  it("does not pretend to know where the car is", async () => {
    await start();
    drive(cruise(0, 100));
    act(() => void vi.advanceTimersByTime(9_900));
    expect(guide().queryByText("Waiting for GPS...")).not.toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(200));
    expect(guide().getByText("Waiting for GPS...")).toBeInTheDocument();
  });

  it("says what to do when the phone may not tell where it is", async () => {
    await start();
    act(() => refuseWatch({ code: 1 }));
    expect(guide().getByText(/Your position cannot be read/)).toBeInTheDocument();
    expect(guide().getByRole("link", { name: "Open in Google Maps" })).toBeInTheDocument();
  });

  it("says so when the phone only knows roughly where it is", async () => {
    await start();
    const rough = later(fixAt(1, 0, { accuracy: 2000 }));
    hear(rough);
    expect(guide().queryByText(/not exact enough/)).not.toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(10_000));
    hear({ ...rough, at: rough.at + 11_000 });
    expect(guide().getByText(/not exact enough/)).toBeInTheDocument();
  });

  // The edge of the screen is where Android goes back, and where somebody moves the map.
  it("only closes the driver's screen when somebody goes back", async () => {
    await start();
    await act(async () => void (await router.navigate(-1)));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(button("Start")).toBeInTheDocument();
    await act(async () => void (await router.navigate(-1)));
    expect(screen.getByText("Went to /station/s1")).toBeInTheDocument();
  });

  const at = turns[9].metres + 500;
  const leave = (from: number, seconds: number) =>
    drive(
      Array.from({ length: seconds }, (_, i) =>
        fixAt(from + i, at, { aside: 60 + i * 2, heading: 200 }),
      ),
    );

  it("looks for another way when the car is off it, and follows that one", async () => {
    await start();
    drive(cruise(0, at, { speed: 40 }));
    let answer!: (value: any) => void;
    vi.mocked(fetchDirections).mockReturnValue(new Promise((resolve) => (answer = resolve)));
    leave(200, 8);
    expect(guide().getByText("Off the route")).toBeInTheDocument();
    expect(guide().getByText("Looking for a new route...")).toBeInTheDocument();
    expect(spoken[spoken.length - 1]).toBe("You are off the route. Looking for a new one.");
    expect(fetchDirections).toHaveBeenCalledTimes(2);
    const [from, to, { heading }] = vi.mocked(fetchDirections).mock.calls[1] as any;
    expect(from.lat).toBeCloseTo(placeAt(at, 70).lat, 3);
    expect(to).toMatchObject({ lat, lng });
    expect(heading).toBe(200);

    await act(async () => answer({ ok: true, directions: DIRECTIONS }));
    expect(spoken[spoken.length - 1]).toBe("The new route is ready.");
    expect(guide().queryByText("Off the route")).not.toBeInTheDocument();
  });

  it("starts with the last one again after it was ended", async () => {
    await start();
    drive(cruise(0, at, { speed: 40 }));
    const other = { ...DIRECTIONS, km: 4.2, steps: DIRECTIONS.steps.map((step, i) => (i ? step : { ...step, now: "The other one." })) };
    vi.mocked(fetchDirections).mockResolvedValue({ ok: true, directions: other });
    leave(200, 8);
    await settle();
    fireEvent.click(guide().getByRole("button", { name: "End" }));
    expect(screen.getByText("4.2 km, about 31 min")).toBeInTheDocument();
    fireEvent.click(button("Start"));
    expect(spoken[spoken.length - 1]).toBe("The other one.");
  });

  it("leaves it to the driver after three times without an answer", async () => {
    await start();
    drive(cruise(0, at, { speed: 40 }));
    vi.mocked(fetchDirections).mockResolvedValue({ ok: false, status: 503, error: "No." });
    for (let i = 0; i < 230; i += 5) {
      leave(200 + i, 5);
      await settle();
    }
    expect(fetchDirections).toHaveBeenCalledTimes(4);
    expect(guide().getByText("Follow the road signs.")).toBeInTheDocument();
    expect(guide().getByRole("link", { name: "Open in Google Maps" })).toBeInTheDocument();
    fireEvent.click(guide().getByRole("button", { name: "Retry" }));
    await settle();
    expect(fetchDirections).toHaveBeenCalledTimes(5);
  });

  it("forgets the question when it is ended", async () => {
    await start();
    drive(cruise(0, at, { speed: 40 }));
    vi.mocked(fetchDirections).mockReturnValue(new Promise(() => {}));
    leave(200, 8);
    const { signal } = vi.mocked(fetchDirections).mock.calls[1][2]!;
    fireEvent.click(guide().getByRole("button", { name: "End" }));
    expect(signal!.aborted).toBe(true);
    expect(watching).toBeNull();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(button("Start")).toBeInTheDocument();
  });

  it("can be quiet", async () => {
    await start();
    fireEvent.click(guide().getByRole("button", { name: "Mute" }));
    drive(cruise(0, 100));
    expect(spoken).toHaveLength(1);
    fireEvent.click(guide().getByRole("button", { name: "Unmute" }));
    // The turn that comes next, in the tap itself.
    expect(spoken).toHaveLength(2);
    expect(spoken[1]).toMatch(/^In \d+ metres\. /);
  });

  it("says that the screen has to stay on when it cannot do that itself", async () => {
    await start();
    expect(guide().getByText("Keep the screen on.")).toBeInTheDocument();
  });

  it("comes back to the car by itself after somebody looked around", async () => {
    await start();
    drive(cruise(0, 100));
    act(() => map.onLeave());
    expect(map.isFollowing).toBe(false);
    expect(guide().getByRole("button", { name: "Back to where I am" })).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(10_000));
    expect(map.isFollowing).toBe(true);
  });

  describe("at the end", () => {
    const arrive = async (options?: Parameters<typeof show>[0]) => {
      await start(options);
      drive(cruise(total - 300, total));
    };

    it("leads to the charger of a sample station", async () => {
      await arrive();
      expect(guide().getByText("You have arrived")).toBeInTheDocument();
      expect(spoken[spoken.length - 1]).toBe(turns[turns.length - 1].now);
      expect(guide().getByRole("link", { name: "Charge here" })).toHaveAttribute("href", "/station/s1");
      expect(watching).toBeNull();
    });

    // This app cannot start those.
    it("asks how it is at a station that is really there", async () => {
      vi.mocked(fetchStationById).mockResolvedValue({
        ok: true,
        station: { ...station, source: { id: 1 } },
      } as never);
      await arrive();
      expect(guide().queryByRole("link", { name: "Charge here" })).not.toBeInTheDocument();
      expect(guide().getByRole("link", { name: "Report how it is" })).toHaveAttribute("href", "/station/s1");
    });

    it("is done at any other place", async () => {
      await ready({
        at: { pathname: "/route", state: { to: { lat, lng, name: "Home" } } },
      });
      fireEvent.click(button("Start"));
      drive(cruise(total - 300, total));
      const dialog = within(screen.getByRole("dialog"));
      expect(dialog.queryByRole("link")).not.toBeInTheDocument();
      fireEvent.click(dialog.getByRole("button", { name: "Done" }));
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });
});
