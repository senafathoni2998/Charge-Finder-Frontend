import type { ChargingStatus, Ticket, TicketPayment } from "./types";
import type { ChargingSpeed, ConnectorType } from "../../models/model";

// Pure parsing/normalization helpers for the station-detail charging flow.
// Extracted from index.tsx so they can be unit-tested in isolation.

export const toCleanString = (value: unknown): string => {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  return "";
};

export const toChargingStatus = (value: unknown): ChargingStatus | null => {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if (normalized === "charging" || normalized === "in_progress") {
    return "charging";
  }
  if (normalized === "done" || normalized === "completed") return "done";
  if (normalized === "idle" || normalized === "not_started") return "idle";
  return null;
};

export const toProgressPercent = (value: unknown): number | null => {
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  return Math.min(100, Math.max(0, Math.round(num)));
};

export const toChargingSpeed = (value: unknown): ChargingSpeed | null => {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (normalized === "NORMAL") return "NORMAL";
  if (normalized === "FAST") return "FAST";
  if (normalized === "ULTRA_FAST" || normalized === "ULTRAFAST") {
    return "ULTRA_FAST";
  }
  return null;
};

export const toDateMs = (value: unknown): number | null => {
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    return value > 1e12 ? value : value * 1000;
  }
  if (typeof value === "string") {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
};

// Builds the WebSocket URL for charging progress updates.
export const buildChargingSocketUrl = (stationId: string): string | null => {
  const baseUrl = import.meta.env.VITE_APP_BACKEND_URL;
  const query = `stationId=${encodeURIComponent(stationId)}`;

  if (baseUrl) {
    try {
      const url = new URL(baseUrl);
      const protocol = url.protocol === "https:" ? "wss" : "ws";
      return `${protocol}://${url.host}/ws/charging-progress?${query}`;
    } catch {
      return null;
    }
  }

  if (typeof window === "undefined") return null;
  const protocol = window.location.protocol === "https:" ? "wss" : "ws";
  return `${protocol}://${window.location.host}/ws/charging-progress?${query}`;
};

const toPositiveNumber = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : null;

const toConnectorType = (value: unknown): ConnectorType | null =>
  value === "CCS2" || value === "Type2" || value === "CHAdeMO" ? value : null;

const toPayment = (value: unknown): TicketPayment | null => {
  if (!value || typeof value !== "object") return null;
  const { status, url, expiresAt } = value as Record<string, unknown>;
  return {
    isPaid: status === "PAID",
    url: toCleanString(url) || null,
    expiresAt: toCleanString(expiresAt) || null,
  };
};

export const buildTicketFromServer = (
  payload: Record<string, unknown>
): Ticket => ({
  id: toCleanString(payload.id ?? payload._id),
  purchasedAt: toCleanString(payload.createdAt),
  chargingStatus: toChargingStatus(payload.chargingStatus) ?? "idle",
  kwh: toPositiveNumber(payload.ticketKwh),
  speed: toChargingSpeed(payload.chargingSpeed),
  amountIdr: toPositiveNumber(payload.amountIdr),
  connectorType: toConnectorType(payload.connectorType),
  payment: toPayment(payload.payment),
});
