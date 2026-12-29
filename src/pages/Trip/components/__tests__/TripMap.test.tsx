import { fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import TripMap from "../TripMap";

const A = { lat: -6.2, lng: 106.8, label: "Jakarta" };
const B = { lat: -6.9, lng: 107.6, label: "Bandung" };

const onPick = vi.fn();
const map = (over: Partial<ComponentProps<typeof TripMap>> = {}) => (
  <TripMap origin={null} destination={null} stops={[]} placing={null} onPick={onPick} {...over} />
);
const tap = (container: HTMLElement) =>
  fireEvent.click(container.querySelector(".leaflet-container")!, { clientX: 0, clientY: 0 });

describe("TripMap", () => {
  beforeEach(() => vi.clearAllMocks());

  it("credits OpenStreetMap, as its licence asks", () => {
    render(map());
    expect(screen.getByRole("link", { name: "OpenStreetMap" })).toBeInTheDocument();
  });

  it("places the point it asks for", () => {
    const { container } = render(map({ placing: "origin" }));
    expect(screen.getByText("Tap the map to place the start")).toBeInTheDocument();
    tap(container);
    expect(onPick).toHaveBeenCalledWith(expect.any(Number), expect.any(Number));
  });

  // A stray tap used to move the destination and leave an old plan on screen.
  it("leaves the trip alone otherwise", () => {
    const { container } = render(map({ origin: A, destination: B }));
    tap(container);
    expect(onPick).not.toHaveBeenCalled();
  });

  it("marks the start, the numbered stops and the end", () => {
    const { container } = render(
      map({ origin: A, destination: B, stops: [{ lat: -6.5, lng: 107.2, label: "Midway" }] }),
    );
    const markers = [...container.querySelectorAll(".leaflet-marker-icon")];
    expect(markers.map((marker) => marker.textContent)).toEqual(["A", "1", "B"]);
  });

  const line = (container: HTMLElement) =>
    container.querySelector(".leaflet-overlay-pane path.leaflet-interactive");

  it("draws the road when it is known", () => {
    const { container } = render(
      map({ origin: A, destination: B, stops: [], road: "_p~iF~ps|U_ulLnnqC_mqNvxq`@" }),
    );
    expect(line(container)).toBeInTheDocument();
    expect(line(container)).not.toHaveAttribute("stroke-dasharray");
  });

  // Straight from stop to stop, which is not how anybody drives.
  it("draws dashes when it is not", () => {
    const { container } = render(map({ origin: A, destination: B, stops: [] }));
    expect(line(container)).toHaveAttribute("stroke-dasharray");
  });
});
