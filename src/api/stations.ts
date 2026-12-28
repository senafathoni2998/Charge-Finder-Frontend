import type { Station, StationAvailability } from "../models/model";
import i18n from "../i18n";
import { isReal, type StationKind } from "../utils/stations";
import { apiRequest } from "./client";

type FetchStationsResult = {
  ok: boolean;
  stations: Station[];
  /**
   * When the list was made, if it is an old one: the service worker (public/sw.js)
   * answers with it while the server cannot be reached.
   */
  savedAt?: number;
  error?: string;
};

type FetchAvailabilityResult = {
  ok: boolean;
  availability: StationAvailability | null;
  error?: string;
};

type FetchStationsParams = {
  lat?: number;
  lng?: number;
  radiusKm?: number;
  /** Real ones need a place. Left out, the server sends samples. */
  kind?: StationKind;
  /** Only stations with one of these plugs, such as "CCS2,Type2". Needs a place. */
  connectorTypes?: string;
  signal?: AbortSignal;
  /** Browsers keep the list for a while. Set this to see a change right away. */
  fresh?: boolean;
};

type FetchStationOptions = Pick<FetchStationsParams, "signal" | "fresh">;

type FetchStationResult = {
  ok: boolean;
  station: Station | null;
  /** The server answered that there is no such station, so trying again is no use. */
  notFound?: boolean;
  error?: string;
};

// What a list of real stations leaves out, because they never have it.
const complete = (station: Station): Station =>
  station.source
    ? { ...station, photos: [], amenities: [], lastUpdatedISO: "" }
    : station;

// Loads stations from the backend, returning an empty list on failures.
export const fetchStations = async (
  params: FetchStationsParams = {}
): Promise<FetchStationsResult> => {
  const { lat, lng, radiusKm, kind, connectorTypes, signal, fresh } = params;
  const query = new URLSearchParams();
  const hasLat = Number.isFinite(lat);
  const hasLng = Number.isFinite(lng);
  if (hasLat && hasLng) {
    query.set("lat", String(lat));
    query.set("lng", String(lng));
    if (Number.isFinite(radiusKm)) {
      query.set("radiusKm", String(radiusKm));
    }
    if (connectorTypes) {
      query.set("connectorTypes", connectorTypes);
    }
  }
  if (kind) query.set("kind", kind);
  const queryString = query.toString();
  const path = queryString ? `/stations?${queryString}` : `/stations`;

  const res = await apiRequest<{ stations?: Station[]; savedAt?: number }>(path, {
    method: "GET",
    signal,
    ...(fresh ? { cache: "no-store" } : {}),
    fallbackError: i18n.t("stations.loadFailed", { ns: "api" }),
  });
  if (!res.ok) {
    return { ok: false, stations: [], error: res.error };
  }
  const stations = Array.isArray(res.data?.stations) ? res.data.stations : [];
  return {
    ok: true,
    // A server from before there were real stations does not know the kinds, and sends
    // samples for each.
    stations: stations
      .filter((station) => !kind || isReal(station) === (kind === "real"))
      .map(complete),
    savedAt: res.data?.savedAt,
  };
};

// Loads a single station by id.
export const fetchStationById = async (
  stationId: string,
  { signal, fresh }: FetchStationOptions = {}
): Promise<FetchStationResult> => {
  if (!stationId) {
    return {
      ok: false,
      station: null,
      error: i18n.t("stations.idMissing", { ns: "api" }),
    };
  }

  const res = await apiRequest<{ station?: Station } | null>(
    `/stations/${encodeURIComponent(stationId)}`,
    {
      method: "GET",
      signal,
      ...(fresh ? { cache: "no-store" } : {}),
      fallbackError: i18n.t("stations.loadOneFailed", { ns: "api" }),
    }
  );
  if (!res.ok) {
    return {
      ok: false,
      station: null,
      error: res.error,
      // 422 is what a malformed id gets, for example from a cut-off link.
      ...(res.status === 404 || res.status === 422 ? { notFound: true } : {}),
    };
  }

  const data = res.data;
  const station =
    data && typeof data === "object"
      ? (data as { station?: Station }).station ?? data
      : null;
  if (!station || typeof station !== "object") {
    return {
      ok: false,
      station: null,
      error: i18n.t("stations.notFound", { ns: "api" }),
    };
  }

  return { ok: true, station: station as Station };
};

// Loads a station's live connector availability (free/occupied ports + status)
// from the uncached availability endpoint. Meant to be polled.
export const fetchStationAvailability = async (
  stationId: string,
  signal?: AbortSignal
): Promise<FetchAvailabilityResult> => {
  if (!stationId) {
    return {
      ok: false,
      availability: null,
      error: i18n.t("stations.idMissing", { ns: "api" }),
    };
  }

  const res = await apiRequest<{ availability?: StationAvailability }>(
    `/stations/${encodeURIComponent(stationId)}/availability`,
    {
      method: "GET",
      signal,
      fallbackError: i18n.t("stations.availabilityFailed", { ns: "api" }),
    }
  );
  if (!res.ok) {
    return { ok: false, availability: null, error: res.error };
  }
  return { ok: true, availability: res.data?.availability ?? null };
};
