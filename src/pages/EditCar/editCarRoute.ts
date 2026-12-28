import type { ConnectorType } from "../../models/model";
import { apiRequest } from "../../api/client";
import i18n from "../../i18n";
import { typedNumber, type CarRequestResult } from "../AddCar/addCarRoute";

/**
 * Updates a vehicle. Connector validation is handled by the form via
 * zodResolver(carFormSchema); navigation is the caller's responsibility.
 */
export async function editCarRequest({
  vehicleId,
  userId,
  name,
  connectorTypes,
  minKW,
  batteryCapacity,
  batteryPercent,
}: {
  vehicleId: string;
  userId: string;
  name: string;
  connectorTypes: ConnectorType[];
  minKW: number;
  batteryCapacity: string;
  batteryPercent: string;
}): Promise<CarRequestResult> {
  if (!vehicleId) {
    return { ok: false, error: i18n.t("vehicles.missing", { ns: "api" }) };
  }
  if (!userId) {
    return { ok: false, error: i18n.t("session.userMissing", { ns: "api" }) };
  }

  const result = await apiRequest("/vehicles/update-vehicle", {
    method: "PATCH",
    body: {
      vehicleId,
      userId,
      name: name.trim() || i18n.t("cars.defaultName", { ns: "api" }),
      connector_type: connectorTypes,
      min_power: minKW,
      // Left out, the server would keep the old one.
      batteryCapacity: typedNumber(batteryCapacity) ?? 0,
      // Here it should: sent again, an old level would look like a new one.
      batteryPercent: typedNumber(batteryPercent) ?? undefined,
    },
    fallbackError: i18n.t("cars.updateFailed", { ns: "api" }),
  });
  return result.ok ? { ok: true } : { ok: false, error: result.error };
}
