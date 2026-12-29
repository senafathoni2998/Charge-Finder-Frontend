import i18n from "../i18n";
import {
  Availability,
  Connector,
  ConnectorType,
  Station,
} from "../models/model";
import {
  StationFilters,
  StationWithDistance,
} from "../pages/MainPage/types";

// common.json has carried the Indonesian station-status strings all along, and
// StationFormCard already used them — the station detail page was the one place
// still shipping hardcoded English whatever language the user had chosen.
export function statusLabel(status: Availability) {
  if (status === "AVAILABLE") return i18n.t("status.available", { ns: "common" });
  if (status === "BUSY") return i18n.t("status.busy", { ns: "common" });
  return i18n.t("status.offline", { ns: "common" });
}

// Currencies with no minor unit in practice. Rp 2.700 is 2,700 whole rupiah;
// rendering "Rp 2.700,00" reads as a mistake to an Indonesian, and the server's
// pricer already rounds to whole rupiah exactly once. A rate per kWh does have a
// fraction sometimes (Rp 2.466,78), and without it the sum on a receipt is wrong.
const ZERO_DECIMAL_CURRENCIES = new Set(["IDR", "JPY", "KRW", "VND"]);

export function formatCurrency(currency: string, value?: number) {
  if (!value && value !== 0) return "—";

  const code = currency?.trim().toUpperCase();

  // Was pinned to en-US, so every amount in the app rendered as "IDR 2,700"
  // instead of "Rp 2.700" — wrong symbol and wrong separators for the primary
  // market. Intl gets both right once it is given the active locale.
  try {
    return new Intl.NumberFormat(i18n.language || "id", {
      style: "currency",
      currency: code,
      ...(ZERO_DECIMAL_CURRENCIES.has(code)
        ? { minimumFractionDigits: 0, maximumFractionDigits: 2 }
        : {}),
    }).format(value);
  } catch {
    // Intl throws on a malformed currency code. A bad code in one station's
    // pricing must not blank out the whole page.
    return `${currency} ${value.toLocaleString(i18n.language || "id")}`;
  }
}

export function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.sin(dLon / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  const c = 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  return R * c;
}

/**
 * A distance the way people say it: "350 m", "3,5 km", "46 km".
 *
 * Returns null when the distance is not known, so callers leave it out instead of
 * printing a number measured from somewhere the person is not.
 */
export function formatDistance(km: number | null | undefined): string | null {
  if (typeof km !== "number" || !Number.isFinite(km) || km < 0) return null;
  // Phone GPS is no better than 10 metres, and "0 m" reads as a broken value.
  const metres = Math.max(10, Math.round(km * 100) * 10);
  if (metres < 1000) return `${metres} m`;
  const digits = km < 10 ? 1 : 0;
  return `${km.toLocaleString(i18n.language || "id", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })} km`;
}

/** Free and total ports across every connector of a station. */
export function stationPorts(
  connectors: Pick<Connector, "ports" | "availablePorts">[]
): { free: number; total: number } {
  return connectors.reduce(
    (sum, connector) => {
      const total = Math.max(0, connector.ports ?? 0);
      const free = Math.min(Math.max(0, connector.availablePorts ?? 0), total);
      return { free: sum.free + free, total: sum.total + total };
    },
    { free: 0, total: 0 }
  );
}

const DEFAULT_MAP_CENTER = { lat: -6.2, lng: 106.8167 };
const DEFAULT_LAT_SPAN = 0.35;
const DEFAULT_LNG_SPAN = 0.45;

export function boundsFromStations(
  stations: Array<{ lat: number; lng: number }>
) {
  const coords = stations
    .map((s) => ({ lat: Number(s.lat), lng: Number(s.lng) }))
    .filter(
      (point) =>
        Number.isFinite(point.lat) &&
        Number.isFinite(point.lng)
    );

  if (!coords.length) {
    const minLat = DEFAULT_MAP_CENTER.lat - DEFAULT_LAT_SPAN / 2;
    const maxLat = DEFAULT_MAP_CENTER.lat + DEFAULT_LAT_SPAN / 2;
    const minLng = DEFAULT_MAP_CENTER.lng - DEFAULT_LNG_SPAN / 2;
    const maxLng = DEFAULT_MAP_CENTER.lng + DEFAULT_LNG_SPAN / 2;
    return {
      minLat,
      maxLat,
      minLng,
      maxLng,
      latSpan: DEFAULT_LAT_SPAN,
      lngSpan: DEFAULT_LNG_SPAN,
    };
  }

  const lats = coords.map((s) => s.lat);
  const lngs = coords.map((s) => s.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  // avoid 0 span
  const latSpan = Math.max(0.00001, maxLat - minLat);
  const lngSpan = Math.max(0.00001, maxLng - minLng);
  return { minLat, maxLat, minLng, maxLng, latSpan, lngSpan };
}

/**
 * Whether one of the connectors has a wanted type and enough power.
 *
 * Both have to hold for the SAME connector. Checked separately, "Type2, at least 50
 * kW" matched a site with a 22 kW Type2 because the CCS2 next to it happened to be
 * fast. No wanted types means any type.
 */
export const hasConnector = (
  connectors: Connector[],
  types: Set<ConnectorType>,
  minKW: number
): boolean =>
  (!types.size && !minKW) ||
  connectors.some(
    (c) => (!types.size || types.has(c.type)) && (!minKW || c.powerKW >= minKW)
  );

/**
 * Applies the map page's filters and sorts the result.
 *
 * Two different points are involved and must not be mixed up:
 *  - `searchCenter` is the middle of the area being searched. It moves when the
 *    person pans the map, and it decides which stations are inside the radius.
 *  - `userLocation` is where the person is. Only this may be shown as a distance.
 *    Pass null when it is unknown; `distanceKm` is then null rather than a number
 *    measured from the map. It defaults to the search centre.
 */
export function filterStations(
  stations: Station[],
  filters: StationFilters,
  searchCenter: { lat: number; lng: number },
  userLocation: { lat: number; lng: number } | null = searchCenter
): StationWithDistance[] {
  const needle = filters.q.trim().toLowerCase();
  const maxDistanceKm = Number.isFinite(filters.radiusKm)
    ? Number(filters.radiusKm)
    : 0;

  return stations
    .map((s) => {
      const point = { lat: s.lat, lng: s.lng };
      return {
        station: {
          ...s,
          distanceKm: userLocation ? haversineKm(userLocation, point) : null,
        },
        centerKm: haversineKm(searchCenter, point),
      };
    })
    .filter(({ station: s, centerKm }) => {
      // Always show stations where user is currently charging
      if (s.isChargingHere) return true;

      const matchesQ =
        !needle ||
        s.name.toLowerCase().includes(needle) ||
        s.address.toLowerCase().includes(needle);

      const matchesStatus = !filters.status || s.status === filters.status;

      const matchesConnector = hasConnector(
        s.connectors,
        filters.connectorSet,
        filters.minKW
      );

      const matchesDistance = !maxDistanceKm || centerKm <= maxDistanceKm;

      return matchesQ && matchesStatus && matchesConnector && matchesDistance;
    })
    .sort((a, b) => {
      // Priority: charging > available, or not known > busy > offline
      const getStatusPriority = (station: StationWithDistance) => {
        if (station.isChargingHere) return 0;
        if (station.status === "AVAILABLE") return 1;
        if (station.status === "UNKNOWN") return 1;
        if (station.status === "BUSY") return 2;
        return 3; // OFFLINE
      };

      const priorityDelta =
        getStatusPriority(a.station) - getStatusPriority(b.station);
      if (priorityDelta !== 0) return priorityDelta;

      // Within same priority, nearest first: to the person when we know where they
      // are, otherwise to the middle of the area they are looking at.
      return (
        (a.station.distanceKm ?? a.centerKm) -
        (b.station.distanceKm ?? b.centerKm)
      );
    })
    .map(({ station }) => station);
}
