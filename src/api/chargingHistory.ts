import i18n from "../i18n";
import { apiRequest } from "./client";

/** A finished charging session, as the server keeps it. */
export type ChargingHistoryEntry = {
  _id: string;
  /** Id of the station. */
  station: string | null;
  stationName: string;
  vehicleName: string | null;
  connectorType: string | null;
  endedAt: string | null;
  outcome: "COMPLETED" | "CANCELLED";
  startingBatteryPercent: number | null;
  batteryPercentage: number | null;
};

type FetchChargingHistoryResult = {
  ok: boolean;
  history: ChargingHistoryEntry[];
  error?: string;
};

// Loads charging history items for the last 3 days.
export const fetchChargingHistory = async (
  signal?: AbortSignal
): Promise<FetchChargingHistoryResult> => {
  const res = await apiRequest<{ history?: ChargingHistoryEntry[] }>(
    "/profile/charging-history",
    {
      method: "GET",
      signal,
      fallbackError: i18n.t("history.loadFailed", { ns: "api" }),
    }
  );
  if (!res.ok) {
    return { ok: false, history: [], error: res.error };
  }
  const history = Array.isArray(res.data?.history) ? res.data.history : [];
  return { ok: true, history };
};
