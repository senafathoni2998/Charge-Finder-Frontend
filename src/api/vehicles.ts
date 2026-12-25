import i18n from "../i18n";
import { apiRequest } from "./client";

// Loads the signed-in user's own vehicles.
export const fetchMyVehicles = async (
  signal?: AbortSignal
): Promise<{ ok: boolean; vehicles: unknown[]; error?: string }> => {
  const res = await apiRequest<{ vehicles?: unknown[] }>("/vehicles", {
    signal,
    fallbackError: i18n.t("vehicles.loadFailed", { ns: "api" }),
  });
  // How the server says that there are none.
  if (!res.ok && res.status === 404) return { ok: true, vehicles: [] };
  if (!res.ok) {
    return { ok: false, vehicles: [], error: res.error };
  }
  const vehicles = res.data?.vehicles;
  return { ok: true, vehicles: Array.isArray(vehicles) ? vehicles : [] };
};
