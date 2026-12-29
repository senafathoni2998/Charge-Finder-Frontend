import type { Station } from "../models/model";

/** Stations that are really there, or samples to try buying a ticket and charging with. */
export type StationKind = "real" | "sample";

/**
 * Whether a station is really there. Those are only here for information: this app cannot
 * start a charger of somebody else, and nobody tells it which ports are taken.
 */
export const isReal = (station: Pick<Station, "source">): boolean =>
  Boolean(station.source);

// Where the real ones come from, and on what conditions.
export const OPEN_CHARGE_MAP = "https://openchargemap.org";
export const DATA_LICENCE = "https://creativecommons.org/licenses/by/4.0/";
