import type { ConnectorType } from "../../models/model";
import type { FilterStatus } from "./types";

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
};

export const DEFAULT_SEARCH_STATE: MainPageSearchState = {
  q: "",
  status: "",
  connectorSet: new Set(),
  minKW: 0,
  radiusKm: DEFAULT_RADIUS_KM,
  selectedId: null,
};

const parseNumber = (raw: string | null, fallback: number, min: number) => {
  if (raw === null) return fallback;
  const parsed = Number(raw);
  // A hand-edited or truncated URL must not be able to put the page into a state
  // its own controls cannot express.
  return Number.isFinite(parsed) && parsed >= min ? parsed : fallback;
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

  if (state.q.trim()) params.set("q", state.q.trim());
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
  if (state.selectedId) params.set("station", state.selectedId);

  return params;
};

/** True when nothing but the defaults is set — used to decide whether a "clear
 *  filters" affordance is worth offering. */
export const isDefaultSearchState = (state: MainPageSearchState): boolean =>
  !state.q.trim() &&
  !state.status &&
  state.connectorSet.size === 0 &&
  state.minKW === 0;
