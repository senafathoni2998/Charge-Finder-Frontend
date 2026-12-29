import { render, screen } from "@testing-library/react";
import { MapContainer } from "react-leaflet";
import { afterEach, describe, expect, it, vi } from "vitest";
import BaseTiles from "../BaseTiles";

const show = () =>
  render(
    <MapContainer center={[-6.2, 106.8]} zoom={11}>
      <BaseTiles />
    </MapContainer>,
  );

describe("the credits on a map", () => {
  afterEach(() => vi.unstubAllEnvs());

  // Asked for by the free server that knows the roads.
  it("say how to reach whoever runs the app, when that is set", () => {
    vi.stubEnv("VITE_CONTACT_EMAIL", " hello@example.test ");
    show();
    expect(screen.getByRole("link", { name: "Contact" })).toHaveAttribute(
      "href",
      "mailto:hello@example.test",
    );
    expect(screen.getByRole("link", { name: "OpenStreetMap" })).toBeInTheDocument();
  });

  it.each(["", "not an address", '"><img src=x>@example.test'])(
    "leave it out when it is %j",
    (value) => {
      vi.stubEnv("VITE_CONTACT_EMAIL", value);
      show();
      expect(screen.queryByRole("link", { name: "Contact" })).not.toBeInTheDocument();
      expect(document.querySelector(".leaflet-control-attribution img")).toBeNull();
      expect(screen.getByRole("link", { name: "OpenStreetMap" })).toBeInTheDocument();
    },
  );
});
