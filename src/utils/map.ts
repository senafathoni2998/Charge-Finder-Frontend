import type { Availability, Station } from "../models/model";
import { isReal, type StationKind } from "./stations";
import { isUnreliable } from "./trust";

export const CHARGING_COLOR = "rgba(0,200,83,0.95)";

// Blue, the convention for "you are here" on every map. It used to share the
// purple of the station clusters, so the two were easy to mix up.
export const USER_COLOR = "#2563EB";

// Not the cyan of "available", because nobody knows that of a real station. The clusters
// have the same purple.
export const REAL_COLOR = "rgba(107,78,240,0.95)";

export function statusColor(status: Availability, isChargingHere = false) {
  if (isChargingHere) return CHARGING_COLOR;
  if (status === "AVAILABLE") return "rgba(0,229,255,0.95)";
  if (status === "BUSY") return "rgba(255,193,7,0.95)";
  return "rgba(244,67,54,0.95)";
}

/** The colour of a station's marker. */
export function markerColor(
  station: Pick<
    Station,
    "source" | "status" | "isChargingHere" | "reportedBroken" | "trustScore"
  >,
) {
  if (!isReal(station)) {
    return statusColor(station.status, station.isChargingHere);
  }
  if (station.status === "OFFLINE") return statusColor("OFFLINE");
  return isUnreliable(station) ? statusColor("BUSY") : REAL_COLOR;
}

/** What those colours mean, with the names of the texts that say so. */
export const LEGEND: Record<StationKind, { label: string; color: string }[]> = {
  real: [
    { label: "mainPage:map.legend.station", color: REAL_COLOR },
    { label: "common:trust.broken", color: statusColor("BUSY") },
    { label: "common:status.offline", color: statusColor("OFFLINE") },
  ],
  sample: [
    { label: "common:status.available", color: statusColor("AVAILABLE") },
    { label: "common:status.busy", color: statusColor("BUSY") },
    { label: "common:status.offline", color: statusColor("OFFLINE") },
    { label: "mainPage:status.charging", color: CHARGING_COLOR },
  ],
};
