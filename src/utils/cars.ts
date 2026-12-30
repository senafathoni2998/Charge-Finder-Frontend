import type { UserCar } from "../features/auth/authSlice";
import i18n from "../i18n";
import type { Connector } from "../models/model";
import { formatTimeAgo } from "./time";

const text = (...values: unknown[]): string | null => {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
};

const number = (...values: unknown[]): number | null => {
  for (const value of values) {
    if (typeof value !== "number" && !text(value)) continue;
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
};

/** Turns a vehicle as the server sends it into the car the app works with. */
export const toUserCar = (vehicle: unknown): UserCar | null => {
  if (!vehicle || typeof vehicle !== "object") return null;
  const data = vehicle as Record<string, unknown>;
  const id = typeof data.id === "number" ? String(data.id) : text(data.id);
  if (!id) return null;
  const active = [data.isActive, data.active, data.is_active].find(
    (value) => typeof value === "boolean",
  );
  return {
    id,
    name: text(data.name) ?? i18n.t("cars.defaultName", { ns: "profile" }),
    connectorTypes: Array.isArray(data.connector_type)
      ? (data.connector_type as UserCar["connectorTypes"])
      : [],
    minKW: number(data.min_power) ?? 0,
    // 0 is how the server notes that it is not known.
    batteryCapacity:
      number(data.batteryCapacity, data.battery_capacity) || null,
    chargingStatus: text(data.chargingStatus, data.charging_status),
    batteryPercent: number(data.batteryPercent, data.battery_percent),
    batteryStatus: text(data.batteryStatus, data.battery_status),
    lastBatteryUpdatedAt: text(
      data.lastBatteryUpdatedAt,
      data.last_battery_updated_at,
    ),
    isActive: active === true,
  };
};

/** How many cars the server lets one account keep. */
export const MAX_CARS = 3;

export const isCarCharging = (car: Pick<UserCar, "chargingStatus">): boolean =>
  car.chargingStatus?.trim().toUpperCase() === "CHARGING";

type BatteryNote = Pick<UserCar, "batteryPercent" | "lastBatteryUpdatedAt">;

/**
 * What is in the battery as far as anybody knows, and how old that is: "63%, 3 hari
 * lalu". The app hears of it only from a driver or a charge, never from the car.
 */
export const batteryLevel = (car: BatteryNote): string | null =>
  car.batteryPercent == null
    ? null
    : [`${Math.round(car.batteryPercent)}%`, formatTimeAgo(car.lastBatteryUpdatedAt)]
        .filter(Boolean)
        .join(", ");

// By then most cars have been driven, or charged somewhere else.
const BATTERY_RECENT_MS = 3 * 60 * 60_000;

/** Whether the battery level can still be true. An older one is only worth showing. */
export const isBatteryRecent = ({
  lastBatteryUpdatedAt,
}: Pick<UserCar, "lastBatteryUpdatedAt">): boolean =>
  !lastBatteryUpdatedAt ||
  !(Date.now() - Date.parse(lastBatteryUpdatedAt) > BATTERY_RECENT_MS);

/** What a car uses when its driver did not say. */
export const KWH_PER_100_KM = 18;

/**
 * What is left in the battery after so many kilometres, in percent. Below zero when it is
 * not enough, and null when nobody knows what is in it now.
 */
export const batteryAfter = (car: UserCar | null, km: number): number | null =>
  car?.batteryPercent == null ||
  !car.batteryCapacity ||
  !isBatteryRecent(car) ||
  isCarCharging(car)
    ? null
    : car.batteryPercent - (km * KWH_PER_100_KM) / car.batteryCapacity;

/** Whether a car can plug in here. One without listed plugs is not ruled out. */
export const carFits = (car: UserCar, connectors: Connector[]): boolean =>
  !car.connectorTypes.length ||
  connectors.some((connector) => car.connectorTypes.includes(connector.type));

/** The active car: the server's choice, else the one last used here, else the first. */
export const pickActiveCarId = (
  cars: UserCar[],
  remembered: string | null,
): string | null =>
  (
    cars.find((car) => car.isActive) ??
    cars.find((car) => car.id === remembered) ??
    cars[0]
  )?.id ?? null;
