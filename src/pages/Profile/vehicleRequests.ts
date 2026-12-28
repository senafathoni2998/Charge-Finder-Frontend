import { apiRequest } from "../../api/client";
import i18n from "../../i18n";

type VehicleRequestResult = {
  ok: boolean;
  error?: string;
};

type DeleteVehicleParams = {
  vehicleId: string;
  userId?: string | null;
};

type SetActiveVehicleParams = {
  vehicleId: string;
  userId?: string | null;
  active?: boolean;
};

// Sends a delete request for a vehicle and returns a simple status object.
export const deleteVehicleRequest = async ({
  vehicleId,
  userId,
}: DeleteVehicleParams): Promise<VehicleRequestResult> => {
  if (!vehicleId) {
    return { ok: false, error: i18n.t("vehicles.missing", { ns: "api" }) };
  }

  const payload: { vehicleId: string; userId?: string } = { vehicleId };
  if (userId && userId.trim()) {
    payload.userId = userId.trim();
  }

  const result = await apiRequest("/vehicles/delete-vehicle", {
    method: "DELETE",
    body: payload,
    fallbackError: i18n.t("cars.deleteFailed", { ns: "api" }),
  });
  return result.ok ? { ok: true } : { ok: false, error: result.error };
};

// Sends a request to mark a vehicle active.
export const setActiveVehicleRequest = async ({
  vehicleId,
  userId,
  active = true,
}: SetActiveVehicleParams): Promise<VehicleRequestResult> => {
  if (!vehicleId) {
    return { ok: false, error: i18n.t("vehicles.missing", { ns: "api" }) };
  }

  const payload: { vehicleId: string; userId?: string; active: boolean } = {
    vehicleId,
    active,
  };
  if (userId && userId.trim()) {
    payload.userId = userId.trim();
  }

  const result = await apiRequest("/vehicles/set-active-vehicle", {
    method: "PATCH",
    body: payload,
    fallbackError: i18n.t("cars.setActiveFailed", { ns: "api" }),
  });
  return result.ok ? { ok: true } : { ok: false, error: result.error };
};
