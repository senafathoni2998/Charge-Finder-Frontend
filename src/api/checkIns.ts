import i18n from "../i18n";
import type { ConnectorType } from "../models/model";
import { apiRequest } from "./client";

/**
 * Station check-ins: a driver's report of what they actually found.
 *
 * `availablePorts` only moves when someone charges through this app, so for any
 * station with other traffic the availability on the map is fiction. Check-ins
 * are the correction.
 *
 * The reporter's coordinates are REQUIRED and must be their real position — the
 * server uses proximity as the eligibility rule. Never substitute a map centre or
 * a default: doing so would let anyone with location denied file reports about
 * stations they have never been near.
 */

export type CheckInOutcome = "WORKING" | "BROKEN" | "OCCUPIED" | "INACCESSIBLE";

export type StationTrust = {
  /** 0–100, or null when there is not enough evidence to answer. */
  score: number | null;
  sampleCount: number;
  confident: boolean;
  minSamples: number;
};

export type CheckIn = {
  id: string;
  outcome: CheckInOutcome;
  connectorType: ConnectorType | null;
  note: string | null;
  createdAt: string;
};

/** What drivers found at a station lately. Everybody counts once, with their latest. */
export type StationReports = {
  days: number;
  people: number;
  outcomes: Record<CheckInOutcome, number>;
  /** The newest first, and not all of them. */
  latest: Pick<CheckIn, "outcome" | "connectorType" | "createdAt">[];
};

export type StationReportsResult = {
  ok: boolean;
  reports: StationReports | null;
  error?: string;
};

type CreateCheckInResult = {
  ok: boolean;
  checkIn?: CheckIn | null;
  trust?: StationTrust | null;
  error?: string;
};

const checkInsPath = (stationId: string) =>
  `/stations/${encodeURIComponent(stationId)}/check-ins`;

export const fetchStationReports = async (
  stationId: string,
  signal?: AbortSignal,
): Promise<StationReportsResult> => {
  const res = await apiRequest<StationReports>(checkInsPath(stationId), {
    signal,
    fallbackError: i18n.t("checkIns.fetchFailed", { ns: "api" }),
  });
  return res.ok
    ? { ok: true, reports: res.data }
    : { ok: false, reports: null, error: res.error };
};

export const createStationCheckIn = async ({
  stationId,
  outcome,
  connectorType,
  note,
  lat,
  lng,
  signal,
}: {
  stationId: string;
  outcome: CheckInOutcome;
  connectorType?: ConnectorType | null;
  note?: string | null;
  /** The reporter's actual position. Proximity IS the eligibility rule. */
  lat: number;
  lng: number;
  signal?: AbortSignal;
}): Promise<CreateCheckInResult> => {
  if (!stationId) {
    return { ok: false, error: i18n.t("stations.missing", { ns: "api" }) };
  }

  const res = await apiRequest<{ checkIn?: CheckIn; trust?: StationTrust }>(
    checkInsPath(stationId),
    {
      method: "POST",
      signal,
      body: {
        outcome,
        lat,
        lng,
        // Omitted rather than null: the server validates with .optional(), which
        // skips undefined but not null.
        ...(connectorType ? { connectorType } : {}),
        ...(note?.trim() ? { note: note.trim() } : {}),
      },
      fallbackError: i18n.t("checkIns.createFailed", { ns: "api" }),
    },
  );

  if (!res.ok) {
    return { ok: false, error: res.error };
  }
  return {
    ok: true,
    checkIn: res.data?.checkIn ?? null,
    trust: res.data?.trust ?? null,
  };
};
