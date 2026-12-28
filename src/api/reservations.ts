import i18n from "../i18n";
import type { Availability, ConnectorType } from "../models/model";
import { apiRequest } from "./client";

/**
 * Client for the reservation API.
 *
 * The backend for this — model, service, controllers, six routes, unit tests —
 * has been written and mounted for a while with no caller at all. This is the
 * missing half.
 *
 * IMPORTANT, and reflected in the UI copy: a reservation does NOT hold a physical
 * port. Capacity is counted against the connector's total `ports`, while
 * `availablePorts` (which charging sessions decrement) is never consulted. So a
 * 2-port connector can carry two reservations and two walk-up sessions at once.
 * It is a plan, not a guarantee, and the product says so rather than implying an
 * assurance it cannot keep.
 */

/** Server-derived: ACTIVE but elapsed reads as EXPIRED; the stored status stays ACTIVE. */
export type ReservationEffectiveStatus = "ACTIVE" | "CANCELLED" | "EXPIRED";

export type ReservationRef = {
  id: string | null;
  name?: string | null;
  address?: string | null;
  /** How a station is now. An older server does not say. */
  status?: Availability | null;
};

export type Reservation = {
  id: string | null;
  /** Without an id, and maybe without a name, once the station was deleted. */
  station: ReservationRef | null;
  connectorType: ConnectorType | null;
  startTime: string | null;
  endTime: string | null;
  status: "ACTIVE" | "CANCELLED";
  effectiveStatus: ReservationEffectiveStatus;
  isPast: boolean;
  vehicle: ReservationRef | null;
  notes: string | null;
  createdAt: string | null;
  updatedAt: string | null;
};

export type ReservationAvailability = {
  stationId: string;
  connectorType: ConnectorType;
  startTime: string;
  endTime: string;
  ports: number;
  reserved: number;
  available: number;
};

type ListResult = { ok: boolean; reservations: Reservation[]; error?: string };
type SingleResult = { ok: boolean; reservation?: Reservation | null; error?: string };
type AvailabilityResult = {
  ok: boolean;
  availability?: ReservationAvailability | null;
  error?: string;
};

export const fetchMyReservations = async (
  signal?: AbortSignal,
): Promise<ListResult> => {
  const res = await apiRequest<{ reservations?: Reservation[] }>("/reservations", {
    method: "GET",
    signal,
    fallbackError: i18n.t("reservations.loadFailed", { ns: "api" }),
  });
  if (!res.ok) {
    return { ok: false, reservations: [], error: res.error };
  }
  return {
    ok: true,
    reservations: Array.isArray(res.data?.reservations)
      ? res.data.reservations
      : [],
  };
};

export const createReservation = async ({
  stationId,
  connectorType,
  startTime,
  endTime,
  vehicleId,
  notes,
  signal,
}: {
  stationId: string;
  connectorType: ConnectorType;
  /** ISO 8601. The server validates and stores as a Date. */
  startTime: string;
  endTime: string;
  vehicleId?: string | null;
  notes?: string | null;
  signal?: AbortSignal;
}): Promise<SingleResult> => {
  const res = await apiRequest<{ reservation?: Reservation }>("/reservations", {
    method: "POST",
    signal,
    body: {
      stationId,
      connectorType,
      startTime,
      endTime,
      // Omit rather than send null: the server's validators use .optional(),
      // which skips undefined but not null.
      ...(vehicleId ? { vehicleId } : {}),
      ...(notes?.trim() ? { notes: notes.trim() } : {}),
    },
    fallbackError: i18n.t("reservations.createFailed", { ns: "api" }),
  });
  if (!res.ok) {
    return { ok: false, error: res.error };
  }
  return { ok: true, reservation: res.data?.reservation ?? null };
};

export const cancelReservation = async (
  reservationId: string,
  signal?: AbortSignal,
): Promise<SingleResult> => {
  if (!reservationId) {
    return { ok: false, error: i18n.t("reservations.idMissing", { ns: "api" }) };
  }

  const res = await apiRequest<{ reservation?: Reservation }>(
    `/reservations/${reservationId}`,
    {
      method: "DELETE",
      signal,
      fallbackError: i18n.t("reservations.cancelFailed", { ns: "api" }),
    },
  );
  if (!res.ok) {
    return { ok: false, error: res.error };
  }
  return { ok: true, reservation: res.data?.reservation ?? null };
};

export const fetchReservationAvailability = async ({
  stationId,
  connectorType,
  startTime,
  endTime,
  signal,
}: {
  stationId: string;
  connectorType: ConnectorType;
  startTime: string;
  endTime: string;
  signal?: AbortSignal;
}): Promise<AvailabilityResult> => {
  const params = new URLSearchParams({
    stationId,
    connectorType,
    startTime,
    endTime,
  });

  const res = await apiRequest<ReservationAvailability>(
    `/reservations/availability?${params.toString()}`,
    {
      method: "GET",
      signal,
      fallbackError: i18n.t("reservations.availabilityFailed", { ns: "api" }),
    },
  );
  if (!res.ok) {
    return { ok: false, error: res.error };
  }
  return { ok: true, availability: res.data ?? null };
};
