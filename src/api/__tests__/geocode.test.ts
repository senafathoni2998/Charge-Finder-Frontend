import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n";
import { reverseGeocode, searchPlaces } from "../geocode";

const fetchMock = vi.fn();
const answer = (body: unknown, status = 200) =>
  fetchMock.mockResolvedValue({ ok: status < 400, status, json: async () => body });
const sent = () => {
  const [url, init] = fetchMock.mock.calls[0];
  return { url, method: init.method, body: JSON.parse(init.body) };
};

beforeEach(() => {
  vi.stubEnv("VITE_APP_BACKEND_URL", "http://api.test/api");
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe("reverseGeocode", () => {
  it("asks our own server for the address, in the language of the app", async () => {
    answer({ address: "Jalan Asia Afrika, Bandung" });
    await i18n.changeLanguage("id");

    expect(await reverseGeocode(-6.92, 107.6)).toEqual({
      ok: true,
      address: "Jalan Asia Afrika, Bandung",
    });
    expect(sent()).toEqual({
      url: "http://api.test/api/places/at",
      method: "POST",
      body: { lat: -6.92, lng: 107.6, language: "id" },
    });
  });

  it("does not ask about a place that is not one", async () => {
    expect(await reverseGeocode(NaN, 20)).toEqual({
      ok: false,
      address: null,
      error: "Invalid coordinates.",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("says so when there is no address", async () => {
    answer({ address: null });
    expect(await reverseGeocode(10, 20)).toEqual({
      ok: false,
      address: null,
      error: "No address found.",
    });
  });

  it("says so when it does not work", async () => {
    answer({ message: "Looking up places failed, please try again later." }, 503);
    expect(await reverseGeocode(10, 20)).toEqual({
      ok: false,
      address: null,
      error: "The search did not work. Try again, or pick the place on the map.",
    });
  });
});

describe("searchPlaces", () => {
  // Not in the address: that is kept in the log of the server, and what people look
  // for can be where they live.
  it("asks our own server, and not in the address of the request", async () => {
    const bandung = { lat: -6.9218457, lng: 107.6070833, label: "Kota Bandung, Jawa Barat" };
    answer({ places: [bandung] });

    expect(await searchPlaces("bandung")).toEqual({ ok: true, places: [bandung] });
    expect(sent()).toEqual({
      url: "http://api.test/api/places/search",
      method: "POST",
      body: { text: "bandung", language: "en" },
    });
  });

  it("finds nothing in an answer without places", async () => {
    answer({});
    expect(await searchPlaces("a")).toEqual({ ok: true, places: [] });
  });

  it("says what else one can do when the search fails", async () => {
    answer({ message: "Looking up places failed, please try again later." }, 503);
    expect(await searchPlaces("a")).toEqual({
      ok: false,
      error: "The search did not work. Try again, or pick the place on the map.",
    });
  });
});
