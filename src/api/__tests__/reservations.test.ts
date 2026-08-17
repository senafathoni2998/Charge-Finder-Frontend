import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  cancelReservation,
  createReservation,
  fetchMyReservations,
  fetchReservationAvailability,
} from "../reservations";

describe("reservations API", () => {
  const baseUrl = "http://localhost:3000";

  const okJson = (data: unknown) => ({
    ok: true,
    status: 200,
    json: async () => data,
  });
  const errJson = (status: number, data: unknown) => ({
    ok: false,
    status,
    json: async () => data,
  });

  const lastCall = () => (global.fetch as any).mock.calls[0];

  beforeEach(() => {
    vi.stubEnv("VITE_APP_BACKEND_URL", baseUrl);
    global.fetch = vi.fn();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  describe("fetchMyReservations", () => {
    it("returns the caller's reservations", async () => {
      (global.fetch as any).mockResolvedValue(
        okJson({ reservations: [{ id: "r1", effectiveStatus: "ACTIVE" }] })
      );

      const res = await fetchMyReservations();

      expect(res.ok).toBe(true);
      expect(res.reservations).toHaveLength(1);
      expect(lastCall()[0]).toContain("/reservations");
    });

    it("returns an empty list rather than undefined on failure", async () => {
      (global.fetch as any).mockResolvedValue(
        errJson(500, { message: "boom" })
      );

      const res = await fetchMyReservations();

      // Callers render this directly; undefined would crash the list.
      expect(res.ok).toBe(false);
      expect(res.reservations).toEqual([]);
    });

    it("tolerates a malformed body", async () => {
      (global.fetch as any).mockResolvedValue(okJson({ reservations: "nope" }));

      const res = await fetchMyReservations();

      expect(res.reservations).toEqual([]);
    });
  });

  describe("createReservation", () => {
    it("posts the booking window and returns the confirmed reservation", async () => {
      (global.fetch as any).mockResolvedValue(
        okJson({ reservation: { id: "r9" } })
      );

      const res = await createReservation({
        stationId: "st1",
        connectorType: "CCS2",
        startTime: "2026-08-12T02:00:00.000Z",
        endTime: "2026-08-12T03:00:00.000Z",
      });

      expect(res.ok).toBe(true);
      expect(res.reservation?.id).toBe("r9");

      const body = JSON.parse(lastCall()[1].body);
      expect(body).toMatchObject({
        stationId: "st1",
        connectorType: "CCS2",
        startTime: "2026-08-12T02:00:00.000Z",
      });
    });

    // The server validates these with .optional(), which skips undefined but NOT
    // null — the same trap that made every station save with an empty Notes box
    // fail with an unattributed 422.
    it("omits optional fields rather than sending null", async () => {
      (global.fetch as any).mockResolvedValue(okJson({ reservation: {} }));

      await createReservation({
        stationId: "st1",
        connectorType: "Type2",
        startTime: "2026-08-12T02:00:00.000Z",
        endTime: "2026-08-12T03:00:00.000Z",
        vehicleId: null,
        notes: "   ",
      });

      const body = JSON.parse(lastCall()[1].body);
      expect(body).not.toHaveProperty("vehicleId");
      expect(body).not.toHaveProperty("notes");
    });

    it("sends notes trimmed when they have content", async () => {
      (global.fetch as any).mockResolvedValue(okJson({ reservation: {} }));

      await createReservation({
        stationId: "st1",
        connectorType: "Type2",
        startTime: "2026-08-12T02:00:00.000Z",
        endTime: "2026-08-12T03:00:00.000Z",
        notes: "  arriving late  ",
      });

      expect(JSON.parse(lastCall()[1].body).notes).toBe("arriving late");
    });

    it("surfaces a capacity rejection instead of pretending it worked", async () => {
      (global.fetch as any).mockResolvedValue(
        errJson(409, { message: "No capacity for that window." })
      );

      const res = await createReservation({
        stationId: "st1",
        connectorType: "CCS2",
        startTime: "2026-08-12T02:00:00.000Z",
        endTime: "2026-08-12T03:00:00.000Z",
      });

      expect(res.ok).toBe(false);
      expect(res.error).toContain("No capacity");
    });
  });

  describe("cancelReservation", () => {
    it("deletes by id", async () => {
      (global.fetch as any).mockResolvedValue(
        okJson({ reservation: { id: "r1", status: "CANCELLED" } })
      );

      const res = await cancelReservation("r1");

      expect(res.ok).toBe(true);
      expect(lastCall()[0]).toContain("/reservations/r1");
      expect(lastCall()[1].method).toBe("DELETE");
    });

    it("refuses an empty id without calling the API", async () => {
      const res = await cancelReservation("");

      expect(res.ok).toBe(false);
      expect(global.fetch).not.toHaveBeenCalled();
    });
  });

  describe("fetchReservationAvailability", () => {
    it("passes the window as query params and returns remaining capacity", async () => {
      (global.fetch as any).mockResolvedValue(
        okJson({
          stationId: "st1",
          connectorType: "CCS2",
          startTime: "2026-08-12T02:00:00.000Z",
          endTime: "2026-08-12T03:00:00.000Z",
          ports: 2,
          reserved: 1,
          available: 1,
        })
      );

      const res = await fetchReservationAvailability({
        stationId: "st1",
        connectorType: "CCS2",
        startTime: "2026-08-12T02:00:00.000Z",
        endTime: "2026-08-12T03:00:00.000Z",
      });

      expect(res.ok).toBe(true);
      expect(res.availability?.available).toBe(1);

      const url = lastCall()[0];
      expect(url).toContain("stationId=st1");
      expect(url).toContain("connectorType=CCS2");
    });
  });
});
