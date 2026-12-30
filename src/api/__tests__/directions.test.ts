import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n";
import { fetchDirections } from "../directions";

const A = { lat: -6.2, lng: 106.8, label: "Home" };
const B = { lat: -6.9, lng: 107.6 };
const answer = (status: number, body: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status }));
const sent = () => {
  const [url, init] = vi.mocked(fetch).mock.calls[0];
  return { url, method: init!.method, body: JSON.parse(init!.body as string) };
};

describe("fetchDirections", () => {
  beforeEach(() => vi.stubEnv("VITE_APP_BACKEND_URL", "http://api.test/api"));
  afterEach(async () => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    await i18n.changeLanguage("en");
  });

  // The address of a request is logged, and where somebody drives from can be their home.
  it("asks for the way without putting the places in the address", async () => {
    vi.stubGlobal("fetch", answer(200, { directions: { km: 1 } }));
    expect(await fetchDirections(A, B)).toEqual({ ok: true, directions: { km: 1 } });
    expect(sent()).toEqual({
      url: "http://api.test/api/directions",
      method: "POST",
      body: { from: { lat: -6.2, lng: 106.8 }, to: B, language: "en" },
    });
  });

  it("says which way a car goes, also when that is north", async () => {
    vi.stubGlobal("fetch", answer(200, { directions: {} }));
    await fetchDirections(A, B, { heading: 0 });
    expect(sent().body.heading).toBe(0);
  });

  it("leaves that out when nobody knows", async () => {
    vi.stubGlobal("fetch", answer(200, { directions: {} }));
    await fetchDirections(A, B, { heading: null });
    expect(sent().body).not.toHaveProperty("heading");
  });

  it("says in the language of the app why there is none", async () => {
    await i18n.changeLanguage("id");
    vi.stubGlobal("fetch", answer(503, { message: "Directions are not available right now." }));
    expect(await fetchDirections(A, B)).toEqual({
      ok: false,
      status: 503,
      error: "Rute di aplikasi sedang tidak tersedia.",
    });
    vi.stubGlobal("fetch", answer(200, {}));
    expect(await fetchDirections(A, B)).toMatchObject({
      ok: false,
      error: "Rute di aplikasi sedang tidak tersedia.",
    });
  });
});
