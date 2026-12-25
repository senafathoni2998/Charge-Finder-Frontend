import type { Availability } from "../models/model";

export const CHARGING_COLOR = "rgba(0,200,83,0.95)";

// Blue, the convention for "you are here" on every map. It used to share the
// purple of the station clusters, so the two were easy to mix up.
export const USER_COLOR = "#2563EB";

export function statusColor(status: Availability, isChargingHere = false) {
  if (isChargingHere) return CHARGING_COLOR;
  if (status === "AVAILABLE") return "rgba(0,229,255,0.95)";
  if (status === "BUSY") return "rgba(255,193,7,0.95)";
  return "rgba(244,67,54,0.95)";
}
