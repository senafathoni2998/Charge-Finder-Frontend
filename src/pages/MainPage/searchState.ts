import type { ConnectorType } from "../../models/model";
import type { FilterStatus, MapView } from "./types";

/**
 * The map page's search state, expressed as URL query params.
 *
 * It used to live entirely in `useState`, so every navigation to a station and
 * back threw away the filters, the query, the selection and the viewport — and
 * comparing options against each other IS the core loop of this product. It also
 * meant a search could not be linked to or shared.
 *
 * Round-tripping through the URL is what makes back-navigation restore the view
 * the user built, and makes that view something they can send to someone else.
 */

export const DEFAULT_RADIUS_KM = 20;

const VALID_CONNECTORS: ConnectorType[] = ["CCS2", "Type2", "CHAdeMO"];
const VALID_STATUSES: FilterStatus[] = ["", "AVAILABLE", "BUSY", "OFFLINE"];

export type MainPageSearchState = {
  q: string;
  status: FilterStatus;
  connectorSet: Set<ConnectorType>;
  minKW: number;
  radiusKm: number;
  selectedId: string | null;
  /** Where the person left the map, or null to open on the nearest stations. */
  view: MapView | null;
  /** "Match my car". Null until the person decides, so the page can default it. */
  matchCar: boolean | null;
  /** Samples instead of the stations that are really there. */
  samples: boolean;
};

export const DEFAULT_SEARCH_STATE: MainPageSearchState = {
  q: "",
  status: "",
  connectorSet: new Set(),
  minKW: 0,
  radiusKm: DEFAULT_RADIUS_KM,
  selectedId: null,
  view: null,
  matchCar: null,
  samples: false,
};

const parseNumber = (raw: string | null, fallback: number, min: number) => {
  if (raw === null) return fallback;
  const parsed = Number(raw);
  // A hand-edited or truncated URL must not be able to put the page into a state
  // its own controls cannot express.
  return Number.isFinite(parsed) && parsed >= min ? parsed : fallback;
};

// "zoom/lat/lng", the order OpenStreetMap uses in its own links.
const parseView = (raw: string | null): MapView | null => {
  const parts = (raw ?? "").split("/");
  if (parts.length !== 3 || parts.some((part) => !part.trim())) return null;
  const [zoom, lat, lng] = parts.map(Number);
  if (![zoom, lat, lng].every(Number.isFinite)) return null;
  if (zoom < 1 || zoom > 20 || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return null;
  }
  return { lat, lng, zoom };
};

const parseMatchCar = (raw: string | null): boolean | null => {
  if (raw === "1") return true;
  if (raw === "0") return false;
  return null;
};

export const parseSearchState = (
  params: URLSearchParams,
): MainPageSearchState => {
  const status = params.get("status") ?? "";
  const connectors = (params.get("connectors") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter((value): value is ConnectorType =>
      VALID_CONNECTORS.includes(value as ConnectorType),
    );

  return {
    q: params.get("q") ?? "",
    status: VALID_STATUSES.includes(status as FilterStatus)
      ? (status as FilterStatus)
      : "",
    connectorSet: new Set(connectors),
    minKW: parseNumber(params.get("minKW"), 0, 0),
    radiusKm: parseNumber(params.get("radiusKm"), DEFAULT_RADIUS_KM, 0),
    selectedId: params.get("station") || null,
    view: parseView(params.get("map")),
    matchCar: parseMatchCar(params.get("car")),
    samples: params.get("samples") === "1",
  };
};

/**
 * Serializes back to params, omitting anything at its default.
 *
 * A URL that spells out every default is unreadable and unshareable — the point
 * of putting state here is that a human can look at it and that it survives being
 * pasted into a message.
 */
export const serializeSearchState = (
  state: MainPageSearchState,
): URLSearchParams => {
  const params = new URLSearchParams();

  // Stored exactly as typed. The search box is controlled by this value, so trimming
  // here deleted each space the moment it was typed and "Central Plaza" could not
  // be entered at all. The filter trims when it compares.
  if (state.q.trim()) params.set("q", state.q);
  if (state.status) params.set("status", state.status);
  if (state.connectorSet.size) {
    // Sorted so the same selection always produces the same URL, whatever order
    // the user ticked the boxes in.
    params.set(
      "connectors",
      VALID_CONNECTORS.filter((type) => state.connectorSet.has(type)).join(","),
    );
  }
  if (state.minKW > 0) params.set("minKW", String(state.minKW));
  if (state.radiusKm !== DEFAULT_RADIUS_KM) {
    params.set("radiusKm", String(state.radiusKm));
  }
  if (state.matchCar !== null) params.set("car", state.matchCar ? "1" : "0");
  if (state.samples) params.set("samples", "1");
  if (state.selectedId) params.set("station", state.selectedId);
  if (state.view) {
    const { zoom, lat, lng } = state.view;
    params.set("map", `${zoom}/${lat.toFixed(4)}/${lng.toFixed(4)}`);
  }

  return params;
};

/** True when nothing but the defaults is set — used to decide whether a "clear
 *  filters" affordance is worth offering. */
export const isDefaultSearchState = (state: MainPageSearchState): boolean =>
  !state.q.trim() &&
  !state.status &&
  state.connectorSet.size === 0 &&
  state.minKW === 0;
