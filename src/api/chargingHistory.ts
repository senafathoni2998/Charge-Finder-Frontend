import i18n from "../i18n";
import type { ChargingSpeed } from "../models/model";
import type { SessionReceipt } from "../utils/receipt";
import { apiRequest } from "./client";

/**
 * A finished charging session, as the server keeps it. Sessions from before there were
 * receipts have no price.
 */
export type ChargingHistoryEntry = Partial<SessionReceipt> & {
  _id: string;
  /** Id of the station. */
  station: string | null;
  stationName: string;
  stationAddress?: string | null;
  vehicleName: string | null;
  connectorType: string | null;
  chargingSpeed?: ChargingSpeed | null;
  startedAt?: string | null;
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

/** What the sessions of a month come to. */
export type ChargingTotal = {
  sessions: number;
  deliveredKwh: number;
  amountIdr: number;
  /** Sessions without a price, which the amount leaves out. */
  unpriced: number;
};

type FetchChargingMonthResult =
  | { ok: true; history: ChargingHistoryEntry[]; total: ChargingTotal }
  | { ok: false; error?: string };

/** The sessions of the month that starts at this moment, the latest hundred of them. */
export const fetchChargingMonth = async (
  month: Date,
  signal?: AbortSignal
): Promise<FetchChargingMonthResult> => {
  const next = new Date(month.getFullYear(), month.getMonth() + 1, 1);
  const period = new URLSearchParams({
    from: month.toISOString(),
    to: next.toISOString(),
  });
  const fallbackError = i18n.t("history.loadFailed", { ns: "api" });
  const res = await apiRequest<{
    history?: ChargingHistoryEntry[];
    total?: ChargingTotal;
  }>(`/profile/charging-history?${period}`, {
    method: "GET",
    signal,
    fallbackError,
  });
  if (!res.ok) return { ok: false, error: res.error };
  const { history, total } = res.data ?? {};
  // A server that does not know months answers with the last three days.
  if (!history || !total) return { ok: false, error: fallbackError };
  return { ok: true, history, total };
};
