import { fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { MemoryRouter, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { UserCar } from "../../../../features/auth/authSlice";
import { DETOUR } from "../../../../hooks/useDetour";
import { EMPTY_FORM, fillIn } from "../../tripForm";
import TripForm from "../TripForm";

const tesla: UserCar = {
  id: "c1",
  name: "Tesla Model 3",
  connectorTypes: ["CCS2"],
  minKW: 50,
  batteryCapacity: 75,
  batteryPercent: 42,
};
const leaf: UserCar = { ...tesla, id: "c2", name: "Leaf", batteryCapacity: null };

const onChange = vi.fn();
const onPlan = vi.fn();
const WhereTo = () => <output>{JSON.stringify(useLocation().state)}</output>;
const show = (over: Partial<ComponentProps<typeof TripForm>> = {}) => {
  const car = over.car === undefined ? tesla : over.car;
  return render(
    <MemoryRouter>
      <TripForm
        form={fillIn(EMPTY_FORM, car)}
        errors={{}}
        onChange={onChange}
        onPlaceChange={vi.fn()}
        cars={[tesla, leaf]}
        placing={null}
        onPickOnMap={vi.fn()}
        onUseMyLocation={vi.fn()}
        locating={false}
        onPlan={onPlan}
        planning={false}
        problem={null}
        locationProblem={null}
        {...over}
        car={car}
      />
      <WhereTo />
    </MemoryRouter>,
  );
};

const options = () => screen.getByRole("button", { name: "More options" });

describe("TripForm", () => {
  beforeEach(() => vi.clearAllMocks());

  it("starts with the car in use and what is left in its battery", () => {
    show();
    expect(screen.getByRole("combobox", { name: "Car" })).toHaveTextContent("Tesla Model 3");
    expect(screen.getByLabelText("Battery when leaving (%)")).toHaveValue(42);
    expect(options()).toHaveAttribute("aria-expanded", "false");
  });

  it("follows another car once that is chosen", () => {
    show();
    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Car" }));
    fireEvent.click(screen.getByRole("option", { name: "Leaf" }));
    expect(onChange).toHaveBeenCalledWith({
      vehicleId: "c2",
      rangeKm: "",
      startBatteryPercent: null,
      minPowerKW: null,
      connectorTypes: null,
    });
  });

  it("asks for the range when the car cannot tell", () => {
    show({ car: leaf });
    expect(screen.getByRole("spinbutton", { name: /Range on a full battery/ })).toBeRequired();
  });

  it("offers to add a car to someone without one, and to come back here", () => {
    show({ car: null, cars: [] });
    expect(screen.queryByRole("combobox", { name: "Car" })).not.toBeInTheDocument();
    const link = screen.getByRole("link", { name: "Add a car" });
    expect(link).toHaveAttribute("href", "/profile/cars/new?next=%2Ftrip");
    fireEvent.click(link);
    expect(screen.getByText(JSON.stringify(DETOUR))).toBeInTheDocument();
  });

  it("opens the other options when one of them needs a look", () => {
    show({ errors: { maxDetourKm: "Enter a number from 0 to 200." } });
    expect(options()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Enter a number from 0 to 200.")).toBeInTheDocument();
  });

  it("changes a number", () => {
    show();
    fireEvent.change(screen.getByLabelText("Battery when leaving (%)"), { target: { value: "90" } });
    expect(onChange).toHaveBeenCalledWith({ startBatteryPercent: "90" });
  });

  it("plans the trip, once", () => {
    const { unmount } = show();
    fireEvent.click(screen.getByRole("button", { name: "Plan trip" }));
    expect(onPlan).toHaveBeenCalledTimes(1);
    unmount();
    show({ planning: true });
    expect(screen.getByRole("button", { name: "Planning…" })).toBeDisabled();
  });

  it("says why there is no plan, where it can be seen", () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    show({ problem: "Could not plan the trip." });
    expect(screen.getByRole("alert")).toHaveTextContent("Could not plan the trip.");
    expect(scrollIntoView).toHaveBeenCalled();
  });

  it("says what choosing no connector means", () => {
    const { unmount } = show();
    expect(screen.queryByText("Connectors, any type")).not.toBeInTheDocument();
    unmount();
    show({ form: { ...fillIn(EMPTY_FORM, tesla), connectorTypes: [] } });
    expect(screen.getByText("Connectors, any type")).toBeInTheDocument();
  });
});
