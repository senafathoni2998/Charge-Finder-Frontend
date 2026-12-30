import type { PlanInput, SavedTrip, TripPoint } from "../../api/trips";
import type { UserCar } from "../../features/auth/authSlice";
import i18n from "../../i18n";
import type { ConnectorType } from "../../models/model";
import { isBatteryRecent, KWH_PER_100_KM } from "../../utils/cars";

export const CONNECTOR_TYPES: ConnectorType[] = ["CCS2", "Type2", "CHAdeMO"];

/** What can be typed in each number field, the same limits as the server's. */
const LIMITS = {
  rangeKm: [1, 2000],
  startBatteryPercent: [0, 100],
  bufferPercent: [0, 90],
  chargeToPercent: [1, 100],
  minPowerKW: [0, 1000],
  maxDetourKm: [0, 200],
  efficiencyKwhPer100Km: [1, 100],
} as const;

export type NumberField = keyof typeof LIMITS;

/** The form as shown. Numbers stay text until the trip is planned. */
export type FilledForm = Record<NumberField, string> & {
  origin: TripPoint | null;
  destination: TripPoint | null;
  connectorTypes: ConnectorType[];
};

/** The form as changed by the person. Null follows the car. */
export type TripFormState = Omit<
  FilledForm,
  "startBatteryPercent" | "minPowerKW" | "connectorTypes"
> & {
  /** Null is the car in use, "" is no car. */
  vehicleId: string | null;
  startBatteryPercent: string | null;
  minPowerKW: string | null;
  connectorTypes: ConnectorType[] | null;
};

export type TripErrors = Partial<
  Record<NumberField | "origin" | "destination", string>
>;

export const EMPTY_FORM: TripFormState = {
  origin: null,
  destination: null,
  vehicleId: null,
  rangeKm: "",
  startBatteryPercent: null,
  bufferPercent: "10",
  chargeToPercent: "80",
  minPowerKW: null,
  maxDetourKm: "25",
  efficiencyKwhPer100Km: String(KWH_PER_100_KM),
  connectorTypes: null,
};

const text = (value: number | null | undefined, fallback: string) =>
  typeof value === "number" ? String(Math.round(value)) : fallback;

/** Whether the server can work out the range from the car. */
export const knowsRange = (car: UserCar | null): boolean =>
  Boolean(car?.batteryCapacity);

/** Fills in whatever the person left to the car. */
export const fillIn = (form: TripFormState, car: UserCar | null): FilledForm => ({
  ...form,
  // Full only when there is no car. One whose level nobody knows may be nearly empty.
  startBatteryPercent:
    form.startBatteryPercent ??
    (car ? text(isBatteryRecent(car) ? car.batteryPercent : null, "") : "100"),
  minPowerKW: form.minPowerKW ?? String(car?.minKW ?? 0),
  connectorTypes: form.connectorTypes ?? car?.connectorTypes ?? [],
});

/** What to ask the planner, or what has to be put right first. */
export const readForm = (
  form: FilledForm,
  car: UserCar | null,
): { input: PlanInput } | { errors: TripErrors } => {
  const say = (key: string, options?: Record<string, unknown>) =>
    i18n.t(`errors.${key}`, { ns: "trip", ...options });
  const errors: TripErrors = {};
  const numbers: Partial<Record<NumberField, number>> = {};

  if (!form.origin) errors.origin = say("origin");
  if (!form.destination) errors.destination = say("destination");

  for (const [name, [min, max]] of Object.entries(LIMITS)) {
    const field = name as NumberField;
    const text = form[field].trim();
    if (!text && field === "rangeKm" && knowsRange(car)) continue;
    const value = Number(text);
    if (text && value >= min && value <= max) numbers[field] = value;
    else errors[field] = say("between", { min, max });
  }
  if (Number(numbers.chargeToPercent) <= Number(numbers.bufferPercent)) {
    errors.chargeToPercent = say("chargeTo");
  }

  if (!form.origin || !form.destination || Object.keys(errors).length) {
    return { errors };
  }
  return {
    input: {
      origin: form.origin,
      destination: form.destination,
      ...(car && { vehicleId: car.id }),
      ...numbers,
      connectorTypes: form.connectorTypes,
    },
  };
};

/** The form that plans a saved trip again. */
export const formOfTrip = (trip: SavedTrip, cars: UserCar[]): TripFormState => ({
  origin: trip.origin,
  destination: trip.destination,
  // The car may have been removed since. Its range was saved with the trip.
  vehicleId: cars.find((car) => car.id === trip.vehicle)?.id ?? "",
  rangeKm: text(trip.fullRangeKm, ""),
  startBatteryPercent: text(trip.startBatteryPercent, ""),
  bufferPercent: text(trip.bufferPercent, EMPTY_FORM.bufferPercent),
  chargeToPercent: text(trip.chargeToPercent, EMPTY_FORM.chargeToPercent),
  minPowerKW: text(trip.minPowerKW, "0"),
  maxDetourKm: text(trip.maxDetourKm, EMPTY_FORM.maxDetourKm),
  efficiencyKwhPer100Km: EMPTY_FORM.efficiencyKwhPer100Km,
  connectorTypes: CONNECTOR_TYPES.filter((type) =>
    trip.allowedConnectorTypes?.includes(type),
  ),
});
