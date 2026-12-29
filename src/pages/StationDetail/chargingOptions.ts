import type { UserCar } from "../../features/auth/authSlice";
import type {
  ChargingSpeed,
  Connector,
  ConnectorType,
} from "../../models/model";

// The least power a plug needs for each speed. The server applies the same limits
// and refuses a ticket it cannot deliver (station-charging-helpers.ts).
const MIN_POWER_KW: Record<ChargingSpeed, number> = {
  NORMAL: 0,
  FAST: 50,
  ULTRA_FAST: 120,
};

const SPEEDS = Object.keys(MIN_POWER_KW) as ChargingSpeed[];

/**
 * The plugs that can deliver this speed to a car.
 * An empty `carTypes` means the car's plugs are unknown, so none are ruled out.
 */
export const usableConnectors = (
  connectors: Connector[],
  carTypes: ConnectorType[],
  speed: ChargingSpeed,
): Connector[] =>
  connectors.filter(
    (connector) =>
      (!carTypes.length || carTypes.includes(connector.type)) &&
      connector.powerKW >= MIN_POWER_KW[speed],
  );

export const speedsFor = (
  connectors: Connector[],
  carTypes: ConnectorType[],
): ChargingSpeed[] =>
  SPEEDS.filter(
    (speed) => usableConnectors(connectors, carTypes, speed).length > 0,
  );

export const hasFreePort = ({ availablePorts = 0 }: Connector): boolean =>
  availablePorts > 0;

/** The plug to suggest: one with a free port if there is any, then the strongest. */
export const pickConnector = (
  connectors: Connector[],
  carTypes: ConnectorType[],
  speed: ChargingSpeed,
): ConnectorType | undefined =>
  usableConnectors(connectors, carTypes, speed).sort(
    (a, b) =>
      Number(hasFreePort(b)) - Number(hasFreePort(a)) ||
      b.powerKW - a.powerKW,
  )[0]?.type;

/** What fills the car's battery: 0 when it is full, and null when that is unknown. */
export const kwhToFull = (
  car: Pick<UserCar, "batteryCapacity" | "batteryPercent"> | null,
): number | null => {
  if (car?.batteryCapacity == null || car.batteryPercent == null) return null;
  const missing = (car.batteryCapacity * (100 - car.batteryPercent)) / 100;
  return Math.round(missing * 10) / 10;
};
