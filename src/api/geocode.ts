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

// Resolves an address for a latitude/longitude.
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

  const res = await apiRequest<{ address?: string | null }>("/places/at", {
    method: "POST",
    body: { lat, lng, language: i18n.resolvedLanguage },
    signal,
    fallbackError: i18n.t("geocode.resolveFailed", { ns: "api" }),
  });
  if (!res.ok) {
    return { ok: false, address: null, error: res.error };
  }
  if (!res.data.address) {
    return {
      ok: false,
      address: null,
      error: i18n.t("geocode.noAddress", { ns: "api" }),
    };
  }
  return { ok: true, address: res.data.address };
};

/**
 * Finds places in Indonesia by name.
 *
 * Only for a search the person asks for, not on every key press: the server may only
 * look up one place a second, for everybody together.
 */
export const searchPlaces = async (
  text: string,
  signal?: AbortSignal,
): Promise<SearchPlacesResult> => {
  const res = await apiRequest<{ places?: Place[] }>("/places/search", {
    method: "POST",
    body: { text, language: i18n.resolvedLanguage },
    signal,
    fallbackError: i18n.t("geocode.searchFailed", { ns: "api" }),
  });
  if (!res.ok) return { ok: false, error: res.error };
  return { ok: true, places: res.data.places ?? [] };
};
