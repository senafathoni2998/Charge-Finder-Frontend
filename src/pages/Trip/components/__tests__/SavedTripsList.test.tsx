import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SavedTrip } from "../../../../api/trips";
import SavedTripsList from "../SavedTripsList";

const trip = {
  id: "t1",
  name: "Weekend trip",
  origin: { lat: 1, lng: 2, label: "Jakarta, Indonesia" },
  destination: { lat: 3, lng: 4, label: "Kota Bandung, Jawa Barat, Indonesia" },
  totalDistanceKm: 130.2,
  totalStops: 1,
} as SavedTrip;

const onOpen = vi.fn();
const onDelete = vi.fn();
const show = (over: Partial<ComponentProps<typeof SavedTripsList>> = {}) =>
  render(
    <SavedTripsList
      trips={[trip]}
      error={null}
      onRetry={vi.fn()}
      onOpen={onOpen}
      onDelete={onDelete}
      {...over}
    />,
  );

describe("SavedTripsList", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows where a trip goes", () => {
    show({ trips: [trip, { ...trip, id: "t2", name: undefined, totalStops: 0 }] });
    expect(screen.getByText("Weekend trip")).toBeInTheDocument();
    // Once under the name, once in place of a name.
    expect(screen.getAllByText("Jakarta, Indonesia to Kota Bandung, Jawa Barat")).toHaveLength(2);
    expect(screen.getByText("130 km, 1 charge")).toBeInTheDocument();
    expect(screen.getByText("130 km, no charging")).toBeInTheDocument();
  });

  it("opens a trip", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    expect(onOpen).toHaveBeenCalledWith(trip);
  });

  it("asks before deleting one", async () => {
    onDelete.mockResolvedValueOnce("Try again.").mockResolvedValueOnce(null);
    show();
    fireEvent.click(screen.getByRole("button", { name: "Delete Weekend trip" }));
    expect(onDelete).not.toHaveBeenCalled();
    const confirm = () => fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    confirm();
    expect(await screen.findByRole("alert")).toHaveTextContent("Try again.");
    confirm();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(onDelete).toHaveBeenCalledWith("t1");
  });

  it("tells loading, empty and failed apart", () => {
    const { container, unmount } = show({ trips: null });
    expect(container.querySelector(".MuiSkeleton-root")).toBeInTheDocument();
    unmount();
    const empty = show({ trips: [] });
    expect(screen.getByText("Trips you save show up here.")).toBeInTheDocument();
    empty.unmount();
    show({ trips: null, error: "Could not load your trips." });
    expect(screen.getByRole("alert")).toHaveTextContent("Could not load your trips.");
  });
});
