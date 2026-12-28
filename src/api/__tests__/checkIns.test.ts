import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createStationCheckIn, fetchStationReports } from "../checkIns";

describe("check-ins API", () => {
  const baseUrl = "http://localhost:3000";

  const okJson = (data: unknown) => ({ ok: true, status: 201, json: async () => data });
  const errJson = (status: number, data: unknown) => ({
    ok: false,
    status,
    json: async () => data,
  });
  const lastCall = () => (global.fetch as any).mock.calls[0];

  const at = { lat: -6.1754, lng: 106.8272 };

  beforeEach(() => {
    vi.stubEnv("VITE_APP_BACKEND_URL", baseUrl);
    global.fetch = vi.fn();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("posts the outcome and the reporter's position", async () => {
    (global.fetch as any).mockResolvedValue(
      okJson({
        checkIn: { id: "c1", outcome: "WORKING" },
        trust: { score: 88, sampleCount: 12, confident: true, minSamples: 4 },
      })
    );

    const res = await createStationCheckIn({
      stationId: "st1",
      outcome: "WORKING",
      ...at,
    });

    expect(res.ok).toBe(true);
    expect(res.trust?.score).toBe(88);
    expect(lastCall()[0]).toContain("/stations/st1/check-ins");

    const body = JSON.parse(lastCall()[1].body);
    // Proximity IS the eligibility rule server-side, so these are not optional.
    expect(body).toMatchObject({ outcome: "WORKING", lat: at.lat, lng: at.lng });
  });

  // Same .optional() trap that made every station save with an empty Notes box
  // fail with an unattributed 422.
  it("omits optional fields rather than sending null", async () => {
    (global.fetch as any).mockResolvedValue(okJson({}));

    await createStationCheckIn({
      stationId: "st1",
      outcome: "BROKEN",
      connectorType: null,
      note: "   ",
      ...at,
    });

    const body = JSON.parse(lastCall()[1].body);
    expect(body).not.toHaveProperty("connectorType");
    expect(body).not.toHaveProperty("note");
  });

  it("trims a note that has content", async () => {
    (global.fetch as any).mockResolvedValue(okJson({}));

    await createStationCheckIn({
      stationId: "st1",
      outcome: "BROKEN",
      note: "  cable is cut  ",
      ...at,
    });

    expect(JSON.parse(lastCall()[1].body).note).toBe("cable is cut");
  });

  it("surfaces the proximity rejection", async () => {
    (global.fetch as any).mockResolvedValue(
      errJson(403, { message: "You need to be at the station to report on it." })
    );

    const res = await createStationCheckIn({
      stationId: "st1",
      outcome: "BROKEN",
      ...at,
    });

    expect(res.ok).toBe(false);
    expect(res.error).toContain("at the station");
  });

  it("refuses an empty station id without calling the API", async () => {
    const res = await createStationCheckIn({
      stationId: "",
      outcome: "WORKING",
      ...at,
    });

    expect(res.ok).toBe(false);
    expect(global.fetch).not.toHaveBeenCalled();
  });
});

describe("what drivers reported lately", () => {
  const answer = {
    days: 7,
    people: 1,
    outcomes: { WORKING: 1, BROKEN: 0, OCCUPIED: 0, INACCESSIBLE: 0 },
    latest: [
      { outcome: "WORKING", connectorType: "CCS2", createdAt: "2026-12-27T03:00:00.000Z" },
    ],
  };

  beforeEach(() => {
    vi.stubEnv("VITE_APP_BACKEND_URL", "http://localhost:3000");
    global.fetch = vi.fn();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("asks for one station", async () => {
    (global.fetch as any).mockResolvedValue({ ok: true, status: 200, json: async () => answer });
    expect(await fetchStationReports("st 1")).toEqual({ ok: true, reports: answer });
    const [url, init] = (global.fetch as any).mock.calls[0];
    expect(url).toMatch(/\/stations\/st%201\/check-ins$/);
    expect(init?.method ?? "GET").toBe("GET");
  });

  it("says why it could not", async () => {
    (global.fetch as any).mockRejectedValue(new TypeError("Failed to fetch"));
    const result = await fetchStationReports("st1");
    expect(result).toEqual({ ok: false, reports: null, error: expect.any(String) });
  });
});
