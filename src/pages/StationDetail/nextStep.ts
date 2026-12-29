import type { UserCar } from "../../features/auth/authSlice";
import { carFits, isCarCharging } from "../../utils/cars";
import { stationPorts } from "../../utils/distance";
import type { Station } from "./types";

/**
 * What the driver can do next at this station. The page has one main button, and this
 * decides what it says and does.
 */
export type NextStep =
  | "checking"
  | "viewCharging"
  | "offline"
  | "login"
  | "addCar"
  | "noFit"
  | "buy"
  | "pay"
  | "chargingElsewhere"
  | "wait"
  | "start";

export type NextStepInput = {
  station: Station;
  signedIn: boolean;
  /** Still asking the server about the driver's ticket or cars. */
  checking: boolean;
  /** The driver has a session running here. */
  charging: boolean;
  cars: UserCar[];
  hasTicket: boolean;
  /** The ticket cannot be used before it is paid. */
  unpaid?: boolean;
};

export const nextStep = ({
  station,
  signedIn,
  checking,
  charging,
  cars,
  hasTicket,
  unpaid,
}: NextStepInput): NextStep => {
  // Before anything about the station: a running session can always be opened and
  // stopped, also when the station has since gone offline.
  if (charging) return "viewCharging";
  if (station.status === "OFFLINE") return "offline";
  if (!signedIn) return "login";
  if (checking) return "checking";
  if (!cars.length) return "addCar";
  if (!cars.some((car) => carFits(car, station.connectors))) return "noFit";
  if (!hasTicket) return "buy";
  if (unpaid) return "pay";
  // The server allows one session at a time.
  if (cars.some(isCarCharging)) return "chargingElsewhere";
  return stationPorts(station.connectors).free > 0 ? "start" : "wait";
};
