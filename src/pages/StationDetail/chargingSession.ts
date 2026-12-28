import { receiptOf, type SessionReceipt } from "../../utils/receipt";
import {
  buildTicketFromServer,
  toCleanString,
  toDateMs,
  toProgressPercent,
} from "./parsing";
import type { ChargingStatus, Ticket } from "./types";

type Payload = Record<string, unknown>;

/** The driver's ticket at this station and how far charging has come. */
export type ChargingSession = {
  /** The one in use, or the next one to use. */
  ticket: Ticket | null;
  status: ChargingStatus;
  /** How the session ended. "unknown" when that could not be found out. */
  outcome: "completed" | "cancelled" | "unknown" | null;
  /** Share of the ticket delivered, 0 to 100. */
  progress: number;
  batteryPercent: number | null;
  remainingMinutes: number | null;
  /**
   * What is being charged, or was: the ticket, or what there was room for in the
   * battery. Outlives the ticket, so it is in the result too.
   */
  kwh: number | null;
  /** How much of that is in the car by now. The server works it out. */
  deliveredKwh: number | null;
  /** What it came to, once it has ended. */
  receipt: SessionReceipt | null;
};

export const NO_SESSION: ChargingSession = {
  ticket: null,
  status: "idle",
  outcome: null,
  progress: 0,
  batteryPercent: null,
  remainingMinutes: null,
  kwh: null,
  deliveredKwh: null,
  receipt: null,
};

const asPayload = (value: unknown): Payload | null =>
  value && typeof value === "object" ? (value as Payload) : null;

const toKwh = (value: unknown): number | null =>
  typeof value === "number" ? value : null;

const minutesUntil = (value: unknown, now: number): number | null => {
  const at = toDateMs(value);
  return at === null ? null : Math.max(0, Math.ceil((at - now) / 60_000));
};

/** The session a ticket from the server describes. */
export const sessionFromTicket = (
  payload: unknown,
  now = Date.now(),
): ChargingSession => {
  const data = asPayload(payload);
  if (!data) return NO_SESSION;
  const ticket = buildTicketFromServer(data);
  return {
    ticket,
    status: ticket.chargingStatus,
    outcome: null,
    progress: toProgressPercent(data.progressPercent) ?? 0,
    batteryPercent: toProgressPercent(data.batteryPercentage),
    remainingMinutes: minutesUntil(data.estimatedCompletionAt, now),
    kwh: toKwh(data.deliverableKwh) ?? ticket.kwh,
    deliveredKwh: toKwh(data.deliveredKwh),
    receipt: null,
  };
};

const endSession = (
  session: ChargingSession,
  outcome: ChargingSession["outcome"],
  result: Payload | null,
): ChargingSession => ({
  ...session,
  // The end can be reported twice, and by then this is the next ticket to use.
  ticket: session.status === "done" ? session.ticket : null,
  status: "done",
  outcome,
  progress:
    outcome === "completed"
      ? 100
      : (toProgressPercent(result?.progressPercent) ?? session.progress),
  batteryPercent:
    toProgressPercent(result?.batteryPercentage) ?? session.batteryPercent,
  remainingMinutes: null,
  kwh: session.kwh ?? (result ? buildTicketFromServer(result).kwh : null),
  deliveredKwh: toKwh(result?.deliveredKwh) ?? session.deliveredKwh,
  receipt: (result && receiptOf(result)) ?? session.receipt,
});

/** Folds a message from the progress socket into the session. */
export const applyMessage = (
  session: ChargingSession,
  payload: Payload,
  now = Date.now(),
): ChargingSession => {
  const type = toCleanString(payload.type).toLowerCase();
  if (type === "completed") {
    return endSession(session, "completed", asPayload(payload.completedTicket));
  }
  if (type === "cancelled" || type === "canceled") {
    return endSession(session, "cancelled", asPayload(payload.cancelledTicket));
  }
  if (type === "started" || type === "progress") {
    return sessionFromTicket(payload.ticket, now);
  }
  return session;
};

/** Marks a session as stopped by the driver, with the server's final figures. */
export const stopSession = (
  session: ChargingSession,
  cancelledTicket: unknown,
): ChargingSession =>
  endSession(session, "cancelled", asPayload(cancelledTicket));

/**
 * How a session ended while nobody was connected to hear about it, going by what the
 * charging history says about its ticket.
 */
export const sessionFromHistory = (
  session: ChargingSession,
  history: Payload[],
): ChargingSession => {
  const entry = history.find(
    ({ ticketId }) => toCleanString(ticketId) === session.ticket?.id,
  );
  if (!entry) return endSession(session, "unknown", null);
  const cancelled = toCleanString(entry.outcome).toUpperCase() === "CANCELLED";
  return endSession(session, cancelled ? "cancelled" : "completed", entry);
};
