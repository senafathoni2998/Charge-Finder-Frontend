import { render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it } from "vitest";
import { TRACK, placeAt } from "../../__tests__/drive";
import RouteMap from "../RouteMap";

const map = (over: Partial<ComponentProps<typeof RouteMap>> = {}) => (
  <RouteMap track={TRACK} {...over} />
);
const lines = (container: HTMLElement) =>
  [...container.querySelectorAll(".leaflet-overlay-pane path")].map((path) =>
    path.getAttribute("stroke"),
  );
const markers = (container: HTMLElement) => container.querySelectorAll(".leaflet-marker-icon");

describe("RouteMap", () => {
  it("shows the whole way with both ends", () => {
    const { container } = render(map());
    expect(lines(container)).toEqual(["#6B4EF0"]);
    expect(markers(container)).toHaveLength(2);
    expect(screen.getByRole("link", { name: "OpenStreetMap" })).toBeInTheDocument();
  });

  it("shows the car the way it goes, and what is behind it in grey", () => {
    const car = placeAt(3000);
    const { container, rerender } = render(map({ car: { ...car, heading: 92 }, passed: 3000 }));
    expect(lines(container)).toEqual(["#8A90A0", "#6B4EF0"]);
    // The destination and the car. Where it began does not matter any more.
    expect(markers(container)).toHaveLength(2);
    expect(container.querySelector("svg[style*=rotate]")).toHaveStyle({ transform: "rotate(90deg)" });

    // A phone that does not know which way it goes gets a dot.
    rerender(map({ car: { ...car, heading: null }, passed: 3000 }));
    expect(container.querySelector("svg[style*=rotate]")).toBeNull();
    expect(markers(container)).toHaveLength(2);
  });

  it("can wait for the first position", () => {
    const { container } = render(map({ car: null }));
    expect(markers(container)).toHaveLength(1);
  });
});
