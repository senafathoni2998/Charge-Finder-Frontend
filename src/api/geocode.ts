import i18n from "../i18n";
import { apiRequest } from "./client";

type ReverseGeocodeResult = {
  ok: boolean;
  address: string | null;
  error?: string;
};

export type Place = { lat: number; lng: number; label: string };

type SearchPlacesResult =
  | { ok: true; places: Place[] }
  | { ok: false; error: string };

/** Asks Nominatim, the place search of OpenStreetMap. */
const askNominatim = <T>(
  path: "search" | "reverse",
  params: Record<string, string>,
  fallbackError: string,
  signal?: AbortSignal,
) => {
  const query = new URLSearchParams({
    format: "jsonv2",
    "accept-language": i18n.language,
    ...params,
  });
  return apiRequest<T>(`https://nominatim.openstreetmap.org/${path}?${query}`, {
    absolute: true,
    headers: { Accept: "application/json" },
    signal,
    fallbackError,
  });
};

// Resolves an address for a latitude/longitude using OpenStreetMap Nominatim.
export const reverseGeocode = async (
  lat: number,
  lng: number,
  signal?: AbortSignal,
): Promise<ReverseGeocodeResult> => {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return {
      ok: false,
      address: null,
      error: i18n.t("geocode.invalidCoordinates", { ns: "api" }),
    };
  }

  const res = await askNominatim<{ display_name?: string }>(
    "reverse",
    { lat: String(lat), lon: String(lng), zoom: "18", addressdetails: "1" },
    i18n.t("geocode.resolveFailed", { ns: "api" }),
    signal,
  );
  if (!res.ok) {
    return { ok: false, address: null, error: res.error };
  }

  const address =
    typeof res.data?.display_name === "string"
      ? res.data.display_name.trim()
      : "";
  if (!address) {
    return {
      ok: false,
      address: null,
      error: i18n.t("geocode.noAddress", { ns: "api" }),
    };
  }
  return { ok: true, address };
};

/**
 * Finds places in Indonesia by name.
 *
 * Only for a search the person asks for. Nominatim's rules forbid looking things up
 * on every key press: https://operations.osmfoundation.org/policies/nominatim/
 */
export const searchPlaces = async (
  text: string,
  signal?: AbortSignal,
): Promise<SearchPlacesResult> => {
  const res = await askNominatim<
    { lat?: string; lon?: string; display_name?: string }[]
  >(
    "search",
    { q: text, countrycodes: "id", limit: "5" },
    i18n.t("geocode.searchFailed", { ns: "api" }),
    signal,
  );
  if (!res.ok) return { ok: false, error: res.error };
  return {
    ok: true,
    places: (Array.isArray(res.data) ? res.data : [])
      .map((place) => ({
        lat: Number(place.lat),
        lng: Number(place.lon),
        label: place.display_name ?? "",
      }))
      .filter(
        (place) =>
          place.label && Number.isFinite(place.lat) && Number.isFinite(place.lng),
      ),
  };
};
