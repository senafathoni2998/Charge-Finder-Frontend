import { useCallback, useEffect, useRef, useState } from "react";
import { fetchMyVehicles } from "../api/vehicles";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import {
  removeCar,
  setActiveCar,
  setCars,
  type UserCar,
} from "../features/auth/authSlice";
import {
  persistCarsToStorage,
  readStoredActiveCarId,
  readStoredAuthToken,
} from "../pages/Profile/profileStorage";
import {
  deleteVehicleRequest,
  setActiveVehicleRequest,
} from "../pages/Profile/vehicleRequests";
import i18n from "../i18n";
import { isCarCharging, pickActiveCarId, toUserCar } from "../utils/cars";

const CHARGING_REFRESH_MS = 60_000;

/**
 * Notes who is signed in. By the time the server answers it can be somebody else, or
 * nobody, and the cars of the one before must not end up in their browser.
 */
const noteUser = () => {
  const token = readStoredAuthToken();
  return { isStillHere: () => readStoredAuthToken() === token };
};

/**
 * The signed-in user's cars.
 *
 * What the browser remembers is shown at once and replaced by the server's list
 * every time a page using this opens. A car's charging status changes on the server
 * when a session ends, whether or not this browser was open, and on a new device
 * there is nothing to remember at all. While a car charges, the server is asked again
 * every minute, and when somebody comes back to the page.
 */
export function useCars() {
  const dispatch = useAppDispatch();
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const cars = useAppSelector((state) => state.auth.cars);
  const activeCarId = useAppSelector((state) => state.auth.activeCarId);
  const [answered, setAnswered] = useState(false);

  // How many changes were made here, and how many of those the server has answered. A
  // list from before the last change, or from while one was going on, is out of date.
  const changes = useRef({ asked: 0, answered: 0 });

  const load = useCallback(
    async (signal?: AbortSignal) => {
      const user = noteUser();
      const { asked, answered } = changes.current;
      const result = await fetchMyVehicles(signal);
      if (signal?.aborted) return;
      const outdated = asked !== answered || asked !== changes.current.asked;
      if (!result.ok || outdated || !user.isStillHere()) return;
      const next = result.vehicles
        .map(toUserCar)
        .filter((car): car is UserCar => !!car);
      const active = pickActiveCarId(next, readStoredActiveCarId());
      dispatch(setCars({ cars: next, activeCarId: active }));
      persistCarsToStorage(next, active);
    },
    [dispatch],
  );

  useEffect(() => {
    if (!isAuthenticated) return;
    const controller = new AbortController();
    void load(controller.signal).then(() => {
      if (!controller.signal.aborted) setAnswered(true);
    });
    return () => controller.abort();
  }, [load, isAuthenticated]);

  const refresh = useCallback(() => load(), [load]);

  const charging = cars.some(isCarCharging);
  useEffect(() => {
    if (!charging) return;
    const timer = setInterval(() => void refresh(), CHARGING_REFRESH_MS);
    const onVisibilityChange = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [charging, refresh]);

  /** Switches to another car. Answers with what went wrong, or null. */
  const setActive = async (carId: string): Promise<string | null> => {
    const user = noteUser();
    const show = (id: string | null) => {
      dispatch(setActiveCar(id));
      persistCarsToStorage(cars, id);
    };
    const change = ++changes.current.asked;
    show(carId);
    const result = await setActiveVehicleRequest({ vehicleId: carId });
    changes.current.answered += 1;
    if (result.ok) return null;
    // Unless another choice was made since.
    if (change === changes.current.asked && user.isStillHere()) show(activeCarId);
    return result.error ?? i18n.t("cars.setActiveFailed", { ns: "api" });
  };

  /** Removes a car for good. Answers with what went wrong, or null. */
  const remove = async (carId: string): Promise<string | null> => {
    const user = noteUser();
    changes.current.asked += 1;
    const result = await deleteVehicleRequest({ vehicleId: carId });
    changes.current.answered += 1;
    if (!result.ok) {
      return result.error ?? i18n.t("cars.deleteFailed", { ns: "api" });
    }
    if (!user.isStillHere()) return null;
    const left = cars.filter((car) => car.id !== carId);
    dispatch(removeCar(carId));
    persistCarsToStorage(left, pickActiveCarId(left, activeCarId));
    return null;
  };

  return {
    cars,
    activeCar: cars.find((car) => car.id === activeCarId) ?? null,
    /** No cars to show yet, and the server has not said whether there are any. */
    loading: isAuthenticated && !cars.length && !answered,
    refresh,
    setActive,
    remove,
  };
}
