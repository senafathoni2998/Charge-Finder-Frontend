import { useState } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { searchPlaces } from "../../api/geocode";
import type { Point } from "../../utils/places";
import { PlaceField } from "..";

vi.mock("../../api/geocode", () => ({ searchPlaces: vi.fn() }));

const CITY = { lat: -6.9, lng: 107.6, label: "Kota Bandung, Jawa Barat, Indonesia" };
const STATION = { lat: -6.91, lng: 107.6, label: "Stasiun Bandung, Jalan Stasiun Barat, Andir, Indonesia" };

const onChange = vi.fn();
function Harness({ start = null, error }: { start?: Point | null; error?: string }) {
  const [value, setValue] = useState(start);
  return (
    <>
      <PlaceField
        label="To"
        value={value}
        onChange={(next) => {
          onChange(next);
          setValue(next);
        }}
        error={error}
      />
      <button>Next</button>
    </>
  );
}

const field = () => screen.getByRole<HTMLInputElement>("textbox", { name: "To" });
const type = (text: string) => fireEvent.change(field(), { target: { value: text } });
const enter = async () => {
  act(() => field().focus());
  await act(async () => void fireEvent.keyDown(field(), { key: "Enter" }));
};

describe("PlaceField", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(searchPlaces).mockResolvedValue({ ok: true, places: [CITY, STATION] });
  });

  it("finds a place by its name", async () => {
    render(<Harness />);
    type("bandung");
    expect(searchPlaces).not.toHaveBeenCalled(); // not on every key
    await enter();
    expect(vi.mocked(searchPlaces).mock.calls.map(([text]) => text)).toEqual(["bandung"]);

    fireEvent.click(screen.getByRole("button", { name: /Stasiun Bandung/ }));
    expect(onChange).toHaveBeenLastCalledWith(STATION);
    expect(field()).toHaveValue("Stasiun Bandung, Jalan Stasiun Barat");
    expect(screen.queryByRole("button", { name: /Kota Bandung/ })).not.toBeInTheDocument();
  });

  // The list came up without a word, and choosing from it left the keyboard at the top
  // of the page.
  it("can be used without seeing it", async () => {
    render(<Harness />);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    type("bandung");
    await enter();
    expect(screen.getByRole("status")).toHaveTextContent("2 places found");

    fireEvent.click(screen.getByRole("button", { name: /Stasiun Bandung/ }));
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    // Not the text field itself, which would bring the keyboard of a phone back up.
    expect(screen.getByRole("group", { name: "To" })).toHaveFocus();
  });

  it("also searches when the person just goes on to the next field", async () => {
    render(<Harness />);
    act(() => field().focus());
    type("bandung");
    await act(async () => screen.getByText("Next").focus());
    expect(await screen.findByRole("button", { name: /Kota Bandung/ })).toBeInTheDocument();

    act(() => field().focus());
    await act(async () => screen.getByText("Next").focus());
    expect(searchPlaces).toHaveBeenCalledTimes(1);
  });

  it("lets go of the place as soon as its name is edited", () => {
    render(<Harness start={CITY} />);
    expect(field()).toHaveValue("Kota Bandung, Jawa Barat");
    type("Kota B");
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(field()).toHaveValue("Kota B");
  });

  it("takes coordinates copied from a maps app", async () => {
    render(<Harness />);
    type("-6.9175, 107.6191");
    await enter();
    expect(onChange).toHaveBeenLastCalledWith({ lat: -6.9175, lng: 107.6191 });
    expect(searchPlaces).not.toHaveBeenCalled();
  });

  it("says when there is no such place", async () => {
    vi.mocked(searchPlaces).mockResolvedValue({ ok: true, places: [] });
    render(<Harness />);
    type("qwerty");
    await enter();
    expect(screen.getByRole("alert")).toHaveTextContent(/No place found/);
  });

  it("can try again after a failed search", async () => {
    vi.mocked(searchPlaces).mockResolvedValueOnce({ ok: false, error: "No connection." });
    render(<Harness />);
    type("bandung");
    await enter();
    expect(screen.getByText("No connection.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByRole("button", { name: /Kota Bandung/ })).toBeInTheDocument();
  });

  it("ignores the answer to an earlier search", async () => {
    let answer: (value: any) => void = () => {};
    vi.mocked(searchPlaces).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    render(<Harness />);
    type("bandu");
    await enter();
    type("bogor");
    await act(async () => answer({ ok: true, places: [CITY] }));
    expect(screen.queryByRole("button", { name: /Kota Bandung/ })).not.toBeInTheDocument();
  });

  it("says what is missing", async () => {
    render(<Harness error="Choose where you are going." />);
    expect(screen.getByText("Choose where you are going.")).toBeInTheDocument();
    await waitFor(() => expect(field()).toBeInvalid());
  });
});
