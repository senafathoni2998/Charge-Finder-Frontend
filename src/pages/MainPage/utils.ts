import i18n from "../../i18n";
import type { StationPricing } from "../../models/model";
import { formatCurrency } from "../../utils/distance";
import { DEFAULT_RADIUS_KM } from "./searchState";
import type { FiltersPanelValues } from "./types";

// Opens driving directions to a station in Google Maps.
export const buildMapsUrl = (lat: number, lng: number) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

/** The price per kWh as people read it, or null when the station has none. */
export const stationPrice = (
  pricing: StationPricing | undefined
): string | null =>
  pricing && pricing.perKwh > 0
    ? `${formatCurrency(pricing.currency, pricing.perKwh)}/kWh`
    : null;

/** Which stations the connector and power filters let through. Empty for all of them. */
export const plugSummary = ({
  connectorSet,
  minKW,
}: Pick<FiltersPanelValues, "connectorSet" | "minKW">): string => {
  const t = (key: string, options = {}) =>
    i18n.t(`filters.summary.${key}`, { ns: "mainPage", ...options });
  return [
    [...connectorSet].join(` ${t("or")} `),
    minKW > 0 ? t("power", { power: minKW }) : "",
  ]
    .filter(Boolean)
    .join(", ");
};

/** One line saying what the filters are doing, for when they are folded away. */
export const filterSummary = ({
  radiusKm,
  useCarFilter,
  connectorSet,
  minKW,
  carName,
}: Pick<
  FiltersPanelValues,
  "radiusKm" | "useCarFilter" | "connectorSet" | "minKW"
> & { carName: string | undefined }): string => {
  const t = (key: string, options = {}) =>
    i18n.t(`filters.summary.${key}`, { ns: "mainPage", ...options });

  return [
    t("distance", { distance: radiusKm }),
    // The connector and power come from the car, so the car says it all.
    useCarFilter
      ? t("car", { car: carName })
      : plugSummary({ connectorSet, minKW }),
  ]
    .filter(Boolean)
    .join(", ");
};

/** How many of the folded-away filters differ from what a new visitor starts with. */
export const countActiveFilters = ({
  radiusKm,
  useCarFilter,
  connectorSet,
  minKW,
}: Pick<
  FiltersPanelValues,
  "radiusKm" | "useCarFilter" | "connectorSet" | "minKW"
>): number =>
  [
    radiusKm !== DEFAULT_RADIUS_KM,
    useCarFilter,
    // Both come from the car while it does the filtering.
    !useCarFilter && connectorSet.size > 0,
    !useCarFilter && minKW > 0,
  ].filter(Boolean).length;

type LatLng = { lat: number; lng: number };

const STATIONS_TO_FRAME = 5;

/**
 * What the map should show when the page decides: the person and the few stations
 * closest to them, or every station while their location is unknown.
 */
export const pointsToFrame = <T extends LatLng & { distanceKm: number | null }>(
  stations: T[],
  person: LatLng | null
): LatLng[] => {
  if (!person) return stations;
  const nearest = [...stations]
    .sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity))
    .slice(0, STATIONS_TO_FRAME);
  return [person, ...nearest];
};

// Identifies a backend-seeded demo station (see getStations' demo seeding). The
// backend stamps the name "<name> (Demo · STATUS)" and a "Demo station …" note.
export const isDemoStation = (station: {
  name?: string;
  notes?: string | null;
}): boolean =>
  Boolean(station.name?.includes("(Demo")) ||
  Boolean(station.notes?.startsWith("Demo station"));
