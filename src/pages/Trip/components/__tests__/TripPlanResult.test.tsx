import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TripPlan } from "../../../../api/trips";
import TripPlanResult from "../TripPlanResult";

const plan: TripPlan = {
  feasible: true,
  origin: { lat: -6.2, lng: 106.8, label: "Jakarta, Indonesia" },
  destination: { lat: -6.9, lng: 107.6, label: "Kota Bandung, Jawa Barat, Indonesia" },
  params: {
    fullRangeKm: 300,
    startBatteryPercent: 90,
    bufferPercent: 10,
    chargeToPercent: 80,
    minPowerKW: 0,
    maxDetourKm: 25,
    allowedConnectorTypes: [],
    efficiencyKwhPer100Km: 18,
  },
  directDistanceKm: 120,
  totalDistanceKm: 130.4,
  totalStops: 1,
  reserveKm: 30,
  usableStartKm: 270,
  perStopUsableKm: 210,
  stops: [
    {
      station: { id: "s1", name: "Midway Charge", address: "KM 60", lat: -6.5, lng: 107.2 },
      connectorType: "CCS2",
      powerKW: 120,
      distanceFromPrevKm: 60,
      cumulativeKm: 60,
      detourKm: 2,
      arrivalBatteryPercent: 25.4,
      departBatteryPercent: 80,
    },
  ],
  legs: [
    { from: { lat: 0, lng: 0, label: "origin" }, to: { lat: 0, lng: 0, label: "Midway Charge" }, distanceKm: 60, arrivalBatteryPercent: 25.4 },
    { from: { lat: 0, lng: 0, label: "Midway Charge" }, to: { lat: 0, lng: 0, label: "destination" }, distanceKm: 70.4, arrivalBatteryPercent: 56.5 },
  ],
};

const onSave = vi.fn();
const show = (over: Partial<ComponentProps<typeof TripPlanResult>> = {}) =>
  render(
    <MemoryRouter>
      <TripPlanResult
        plan={plan}
        onSave={onSave}
        saveState={{ saving: false, saved: false, error: null }}
        {...over}
      />
    </MemoryRouter>,
  );

describe("TripPlanResult", () => {
  beforeEach(() => vi.clearAllMocks());

  it("tells the trip from start to end", () => {
    show();
    expect(screen.getByRole("heading", { name: "You get there with 1 charge" })).toBeInTheDocument();
    const steps = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(steps.map((step) => step.textContent)).toEqual([
      "AJakarta, IndonesiaLeave with 90%",
      "1Midway ChargeAfter 60 km, arrive with 25%, charge to 80%CCS2, 120 kWDirections to here",
      "BKota Bandung, Jawa BaratAfter 70 km, arrive with 57%Directions to here",
    ]);
    expect(screen.getByRole("link", { name: "Midway Charge" })).toHaveAttribute("href", "/station/s1");
  });

  it("leads to every stop itself", () => {
    show();
    expect(screen.getByRole("link", { name: "Directions to here: Midway Charge" })).toHaveAttribute(
      "href",
      "/station/s1/route",
    );
  });

  // It can be where somebody lives, and addresses are remembered and counted.
  it("leads to the destination without putting it in the address", () => {
    const Elsewhere = () => {
      const { pathname, search, state } = useLocation();
      return <p>{JSON.stringify([pathname + search, state])}</p>;
    };
    render(
      <MemoryRouter>
        <Routes>
          <Route
            path="/"
            element={
              <TripPlanResult
                plan={plan}
                onSave={onSave}
                saveState={{ saving: false, saved: false, error: null }}
              />
            }
          />
          <Route path="*" element={<Elsewhere />} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(
      screen.getByRole("link", { name: "Directions to here: Kota Bandung, Jawa Barat" }),
    );
    expect(
      screen.getByText(
        JSON.stringify(["/route", { to: { lat: -6.9, lng: 107.6, name: "Kota Bandung, Jawa Barat" } }]),
      ),
    ).toBeInTheDocument();
  });

  it("says whose data the stations are, when there are any", () => {
    show();
    expect(screen.getByRole("link", { name: "Open Charge Map" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "CC BY 4.0" })).toBeInTheDocument();
  });

  it("does not when there is no stop", () => {
    show({ plan: { ...plan, stops: [], totalStops: 0 } });
    expect(screen.queryByRole("link", { name: "Open Charge Map" })).not.toBeInTheDocument();
  });

  // Which app to have on the phone before leaving.
  it("says who runs a station", () => {
    const [stop] = plan.stops;
    show({
      plan: { ...plan, stops: [{ ...stop, station: { ...stop.station, operator: "PLN" } }] },
    });
    expect(screen.getByText("CCS2, 120 kW, PLN")).toBeInTheDocument();
  });

  describe("a stop that drivers reported on", () => {
    const [stop] = plan.stops;
    const showStop = (found: object) => {
      show({ plan: { ...plan, stops: [{ ...stop, station: { ...stop.station, ...found } }] } });
      return within(screen.getByRole("list")).getAllByRole("listitem")[1];
    };
    const WARNING = "Drivers say you may not be able to charge here, but there is no better route.";

    // The server only plans one of these when nothing else will do.
    it.each([
      ["as not working", { reportedBroken: true, trustScore: null, trustSampleCount: 1 }, "Reported as not working"],
      ["with a poor score", { reportedBroken: false, trustScore: 39, trustSampleCount: 9 }, "39% works"],
    ])("warns about one %s", (_, found, label) => {
      const step = showStop(found);
      expect(within(step).getByText(label)).toBeInTheDocument();
      expect(within(step).getByText(WARNING)).toBeInTheDocument();
    });

    it("says how well another one works", () => {
      const step = showStop({ reportedBroken: false, trustScore: 92, trustSampleCount: 9 });
      expect(within(step).getByText("92% works")).toBeInTheDocument();
      expect(within(step).queryByText(WARNING)).not.toBeInTheDocument();
    });
  });

  // The server does not know the roads, so a tight plan can fall short.
  it("does not pass an estimate off as the real distance", () => {
    show();
    expect(screen.getByText(/^About 130 km by road\. This is an estimate/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open route in Google Maps" })).toHaveAttribute(
      "href",
      "https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=-6.2%2C106.8&destination=-6.9%2C107.6&waypoints=-6.5%2C107.2",
    );
  });

  describe("a plan by real roads", () => {
    const [first, last] = plan.legs;
    const measured: TripPlan = {
      ...plan,
      road: { line: "_p~iF~ps|U", minutes: 178 },
      legs: [
        { ...first, minutes: 50 },
        { ...last, minutes: 128 },
      ],
    };

    it("says how long it takes to drive, in all and to each stop", () => {
      show({ plan: measured });
      expect(
        screen.getByText("130 km by road, about 3 hr of driving without traffic."),
      ).toBeInTheDocument();
      expect(screen.queryByText(/This is an estimate/)).not.toBeInTheDocument();
      const steps = within(screen.getByRole("list")).getAllByRole("listitem");
      expect(steps.map((step) => step.textContent)).toEqual([
        "AJakarta, IndonesiaLeave with 90%",
        "1Midway ChargeAfter 60 km (50 min), arrive with 25%, charge to 80%CCS2, 120 kWDirections to here",
        "BKota Bandung, Jawa BaratAfter 70 km (2 hr 10 min), arrive with 57%Directions to here",
      ]);
    });

    // The rules of the server that knows the roads.
    it("says whose data the roads are, and where to repair them", () => {
      show({ plan: measured });
      expect(screen.getByRole("link", { name: "OpenStreetMap" })).toHaveAttribute(
        "href",
        "https://www.openstreetmap.org/copyright",
      );
      expect(screen.getByRole("link", { name: "Report it" })).toHaveAttribute(
        "href",
        "https://www.openstreetmap.org/fixthemap",
      );
    });

    it("says neither about an estimate", () => {
      show();
      expect(screen.queryByRole("link", { name: "OpenStreetMap" })).not.toBeInTheDocument();
    });
  });

  it("says when no charging is needed", () => {
    show({ plan: { ...plan, stops: [], totalStops: 0, legs: plan.legs.slice(1) } });
    expect(screen.getByRole("heading", { name: "You get there without charging" })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("says why a trip does not work, with nothing to save", () => {
    show({ plan: { ...plan, feasible: false, reason: "No station within range.", stops: [], legs: [] } });
    expect(screen.getByRole("heading", { name: "This trip doesn't work yet" })).toBeInTheDocument();
    expect(screen.getByText("No station within range.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save trip" })).not.toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("saves under a name", () => {
    show();
    fireEvent.change(screen.getByLabelText("Trip name (optional)"), { target: { value: "Bandung run" } });
    fireEvent.click(screen.getByRole("button", { name: "Save trip" }));
    expect(onSave).toHaveBeenCalledWith("Bandung run");
  });

  it("does not offer to save the same trip twice", () => {
    show({ saveState: { saving: false, saved: true, error: null } });
    expect(screen.getByText("Trip saved.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save trip" })).not.toBeInTheDocument();
  });

  it("says why it was not saved", () => {
    show({ saveState: { saving: false, saved: false, error: "Could not save your trip." } });
    expect(screen.getByRole("alert")).toHaveTextContent("Could not save your trip.");
  });
});
