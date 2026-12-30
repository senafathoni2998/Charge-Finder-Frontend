import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import type { ConnectorType } from "../../models/model";

export type AuthState = {
  isAuthenticated: boolean;
  email: string | null;
  userId: string | null;
  name: string | null;
  region: string | null;
  role: UserRole | null;
  cars: UserCar[];
  activeCarId: string | null;
  /** Why the server signed them out, until they have seen it. */
  notice: string | null;
  /** They have just deleted their account, and have not been told yet that it is done. */
  isFarewell?: boolean;
};

type UserRole = "admin" | "user";

/** Whoever the server just signed in. The fields can be missing or empty. */
export type SignedInUser = {
  id?: string | number;
  email?: string;
  name?: string;
  region?: string;
  role?: string;
  token?: string;
  /** False for whoever only signs in with Google. */
  hasPassword?: boolean;
};

export type UserCar = {
  id: string;
  name: string;
  connectorTypes: ConnectorType[];
  minKW: number;
  batteryCapacity?: number | null;
  chargingStatus?: string | null;
  batteryPercent?: number | null;
  batteryStatus?: string | null;
  lastBatteryUpdatedAt?: string | null;
  isActive?: boolean;
};

const SIGNED_OUT: AuthState = {
  isAuthenticated: false,
  email: null,
  userId: null,
  name: null,
  region: null,
  role: null,
  cars: [],
  activeCarId: null,
  notice: null,
};

const VALID_CONNECTORS = new Set<ConnectorType>(["CCS2", "Type2", "CHAdeMO"]);

const normalizeRole = (role: unknown): UserRole | null => {
  if (typeof role !== "string") return null;
  const normalized = role.trim().toLowerCase();
  if (normalized === "admin") return "admin";
  if (normalized === "user") return "user";
  return null;
};

const sanitizeCar = (data: unknown): UserCar | null => {
  if (!data || typeof data !== "object") return null;
  const raw = data as Partial<UserCar>;
  const id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : null;
  if (!id) return null;
  const name =
    typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : "My EV";
  const connectorTypes = Array.isArray(raw.connectorTypes)
    ? raw.connectorTypes.filter((c): c is ConnectorType =>
        VALID_CONNECTORS.has(c as ConnectorType)
      )
    : [];
  const minKW = Number.isFinite(raw.minKW) ? Number(raw.minKW) : 0;
  const batteryCapacityRaw =
    typeof raw.batteryCapacity === "number"
      ? raw.batteryCapacity
      : typeof raw.batteryCapacity === "string"
      ? Number(raw.batteryCapacity)
      : typeof (raw as { battery_capacity?: unknown }).battery_capacity ===
        "number"
      ? (raw as { battery_capacity?: unknown }).battery_capacity
      : typeof (raw as { battery_capacity?: unknown }).battery_capacity ===
        "string"
      ? Number((raw as { battery_capacity?: unknown }).battery_capacity)
      : Number.NaN;
  const batteryCapacity = Number.isFinite(batteryCapacityRaw)
    ? Number(batteryCapacityRaw)
    : null;
  const chargingStatus =
    typeof raw.chargingStatus === "string" && raw.chargingStatus.trim()
      ? raw.chargingStatus.trim()
      : null;
  const isActive =
    typeof raw.isActive === "boolean"
      ? raw.isActive
      : typeof (raw as { active?: unknown }).active === "boolean"
      ? Boolean((raw as { active?: unknown }).active)
      : typeof (raw as { is_active?: unknown }).is_active === "boolean"
      ? Boolean((raw as { is_active?: unknown }).is_active)
      : false;
  const batteryPercentRaw =
    typeof raw.batteryPercent === "number"
      ? raw.batteryPercent
    : typeof raw.batteryPercent === "string"
      ? Number(raw.batteryPercent)
      : Number.NaN;
  const batteryPercent = Number.isFinite(batteryPercentRaw)
    ? Number(batteryPercentRaw)
    : null;
  const batteryStatus =
    typeof raw.batteryStatus === "string" && raw.batteryStatus.trim()
      ? raw.batteryStatus.trim()
      : null;
  const lastBatteryUpdatedAt =
    typeof raw.lastBatteryUpdatedAt === "string" &&
    raw.lastBatteryUpdatedAt.trim()
      ? raw.lastBatteryUpdatedAt.trim()
      : null;
  return {
    id,
    name,
    connectorTypes,
    minKW,
    batteryCapacity,
    chargingStatus,
    batteryPercent,
    batteryStatus,
    lastBatteryUpdatedAt,
    isActive,
  };
};

const parseCars = (raw: string | null): UserCar[] => {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data.map(sanitizeCar).filter(Boolean) as UserCar[];
  } catch {
    return [];
  }
};

const parseLegacyCar = (raw: string | null): UserCar | null => {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Partial<UserCar>;
    if (!data || typeof data !== "object") return null;
    const name =
      typeof data.name === "string" && data.name.trim()
        ? data.name.trim()
        : "My EV";
    const connectorTypes = Array.isArray(data.connectorTypes)
      ? data.connectorTypes.filter((c): c is ConnectorType =>
          VALID_CONNECTORS.has(c as ConnectorType)
        )
      : [];
    const minKW = Number.isFinite(data.minKW) ? Number(data.minKW) : 0;
    const id = `car-${Date.now()}`;
    return {
      id,
      name,
      connectorTypes,
      minKW,
      batteryCapacity: null,
      chargingStatus: null,
      batteryPercent: null,
      batteryStatus: null,
      lastBatteryUpdatedAt: null,
      isActive: false,
    };
  } catch {
    return null;
  }
};

const ensureActiveCarId = (
  cars: UserCar[],
  activeId: string | null
): string | null => {
  if (activeId && cars.some((c) => c.id === activeId)) return activeId;
  return cars.length ? cars[0].id : null;
};

/** What this browser remembers of who signed in, on any of its tabs. */
export const storedAuth = (): AuthState => {
  if (typeof window === "undefined") return SIGNED_OUT;
  try {
    const token = window.localStorage.getItem("cf_auth_token");
    const email = window.localStorage.getItem("cf_auth_email");
    const userId = window.localStorage.getItem("cf_auth_id");
    const name = window.localStorage.getItem("cf_profile_name");
    const region = window.localStorage.getItem("cf_profile_region");
    const role = normalizeRole(window.localStorage.getItem("cf_profile_role"));
    const cars = parseCars(window.localStorage.getItem("cf_user_cars"));
    const legacyCar = parseLegacyCar(
      window.localStorage.getItem("cf_user_car")
    );
    const mergedCars = cars.length ? cars : legacyCar ? [legacyCar] : [];
    const storedActive = window.localStorage.getItem("cf_active_car_id");
    const activeCarId = ensureActiveCarId(mergedCars, storedActive);
    return {
      isAuthenticated: !!token,
      email: email ?? null,
      userId: userId ?? null,
      name: name && name.trim() ? name.trim() : null,
      region: region && region.trim() ? region.trim() : null,
      role,
      cars: mergedCars,
      activeCarId,
      notice: null,
    };
  } catch {
    return SIGNED_OUT;
  }
};

const authSlice = createSlice({
  name: "auth",
  initialState: storedAuth(),
  reducers: {
    login(
      state,
      action: PayloadAction<{
        userId: string;
        email: string;
        name: string | null;
        region: string | null;
        role?: string | null;
      }>
    ) {
      // A link for a new password signs in as well, whoever was signed in here before.
      if (state.userId !== action.payload.userId) {
        state.cars = [];
        state.activeCarId = null;
      }
      state.isAuthenticated = true;
      state.userId = action.payload.userId;
      state.name = action.payload.name;
      state.email = action.payload.email;
      state.region = action.payload.region;
      state.role = normalizeRole(action.payload.role);
      state.notice = null;
      delete state.isFarewell;
    },
    updateProfile(
      state,
      action: PayloadAction<{
        name: string | null;
        region: string | null;
        role?: string | null;
      }>
    ) {
      state.name = action.payload.name;
      state.region = action.payload.region;
      if (Object.prototype.hasOwnProperty.call(action.payload, "role")) {
        state.role = normalizeRole(action.payload.role);
      }
    },
    emailChanged(state, action: PayloadAction<string>) {
      state.email = action.payload;
    },
    setCars(
      state,
      action: PayloadAction<{
        cars: UserCar[];
        activeCarId?: string | null;
      }>
    ) {
      const sanitized = action.payload.cars
        .map(sanitizeCar)
        .filter(Boolean) as UserCar[];
      const requestedActive = action.payload.activeCarId ?? state.activeCarId;
      state.cars = sanitized;
      state.activeCarId = ensureActiveCarId(sanitized, requestedActive);
    },
    addCar(state, action: PayloadAction<UserCar>) {
      state.cars.push(action.payload);
      state.activeCarId = action.payload.id;
    },
    removeCar(state, action: PayloadAction<string>) {
      const nextCars = state.cars.filter((c) => c.id !== action.payload);
      state.cars = nextCars;
      if (state.activeCarId === action.payload) {
        state.activeCarId = nextCars.length ? nextCars[0].id : null;
      }
    },
    setActiveCar(state, action: PayloadAction<string | null>) {
      state.activeCarId = action.payload;
    },
    logout: () => SIGNED_OUT,
    /** Signed out by the server instead of by the person, and why. */
    sessionEnded: (_state, action: PayloadAction<string>) => ({
      ...SIGNED_OUT,
      notice: action.payload,
    }),
    accountDeleted: () => ({ ...SIGNED_OUT, isFarewell: true }),
    noticeSeen(state) {
      state.notice = null;
      delete state.isFarewell;
    },
  },
});

export const {
  accountDeleted,
  login,
  logout,
  noticeSeen,
  sessionEnded,
  setCars,
  addCar,
  removeCar,
  setActiveCar,
  updateProfile,
  emailChanged,
} = authSlice.actions;
export default authSlice.reducer;
