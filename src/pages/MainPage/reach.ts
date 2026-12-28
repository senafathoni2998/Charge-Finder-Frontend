import type { UserCar } from "../../features/auth/authSlice";
import type { ConnectorType, Station } from "../../models/model";
import { isBatteryRecent, isCarCharging } from "../../utils/cars";
import { haversineKm, stationPorts } from "../../utils/distance";
import { isReal } from "../../utils/stations";
import { isUnreliable, trustLevel } from "../../utils/trust";

// A road is this much longer than the straight line. The same as ROAD_FACTOR in
// trip-planner-service.ts on the server.
const ROAD_FACTOR = 1.4;

// Where cars start to warn.
const LOW_BATTERY_PERCENT = 20;

const MAX_OTHERS = 3;

/** What is left in the battery of a car that has to charge soon. Null for any other. */
export const lowBatteryPercent = (car: UserCar | null): number | null =>
  car?.batteryPercent == null ||
  car.batteryPercent > LOW_BATTERY_PERCENT ||
  !isBatteryRecent(car) ||
  isCarCharging(car)
    ? null
    : Math.round(car.batteryPercent);

/** Whether somebody can plug in at a sample now, going by the ports it is given. */
export const isFree = (
  station: Pick<Station, "status" | "connectors" | "isChargingHere">,
): boolean => {
  const { free, total } = stationPorts(station.connectors);
  return (
    station.status === "AVAILABLE" &&
    // The station somebody is charging at is no answer to where they can go next.
    !station.isChargingHere &&
    (total === 0 || free > 0)
  );
};

export type Reachable = {
  /** Has only the connectors that fit the car. */
  station: Station;
  roadKm: number;
};

export type Reach = {
  /** How many are within reach, whatever their state. */
  count: number;
  /** The closest one, whatever its state. */
  closest: Reachable | null;
  /**
   * The closest one that drivers do not report as broken. When nothing is within reach,
   * this one and `closest` are the only ones, and too far.
   */
  nearest: Reachable | null;
  /** The closest of those that drivers report as working. Can be the same one. */
  proven: Reachable | null;
  /** A few more, the broken ones last. */
  others: Reachable[];
};

type LatLng = { lat: number; lng: number };

/**
 * Where a driver with little left in the battery can still go. Only to stations that are
 * really there, and nobody knows which of those have a free port.
 *
 * `rangeKm` is how far the car gets, or null while that is not known: then nothing is
 * too far. No `plugs` means that any plug will do.
 */
export const findReachable = (
  stations: Station[],
  {
    from,
    rangeKm,
    plugs,
  }: { from: LatLng; rangeKm: number | null; plugs: ConnectorType[] },
): Reach => {
  const candidates = stations
    .filter((station) => isReal(station) && station.status !== "OFFLINE")
    .map((station) => ({
      ...station,
      connectors: station.connectors.filter(
        ({ type }) => !plugs.length || plugs.includes(type),
      ),
    }))
    .filter(({ connectors }) => !plugs.length || connectors.length)
    .map((station) => ({
      station,
      roadKm: haversineKm(from, station) * ROAD_FACTOR,
    }))
    .sort((a, b) => a.roadKm - b.roadKm);

  const isUsable = (item: Reachable) => !isUnreliable(item.station);

  const within = candidates.filter(
    ({ roadKm }) => rangeKm === null || roadKm <= rangeKm,
  );
  const pool = within.length ? within : candidates;
  const nearest = pool.find(isUsable) ?? null;
  const proven =
    within.find(
      (item) => isUsable(item) && trustLevel(item.station.trustScore) === "good",
    ) ?? null;

  return {
    count: within.length,
    closest: pool[0] ?? null,
    nearest,
    proven,
    others: within
      .filter((item) => item !== nearest && item !== proven)
      // Keeps the order by distance among equals.
      .sort((a, b) => Number(isUsable(b)) - Number(isUsable(a)))
      .slice(0, MAX_OTHERS),
  };
};
