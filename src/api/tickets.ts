import type { ChargingSpeed, ConnectorType } from "../models/model";
import i18n from "../i18n";
import { apiRequest } from "./client";

type RequestChargingTicketParams = {
  stationId: string;
  connectorType?: ConnectorType;
  chargingSpeed?: ChargingSpeed;
  ticketKwh?: number;
  /** The price somebody agreed to. */
  expectedAmountIdr?: number;
  signal?: AbortSignal;
};

type RequestChargingTicketResult = {
  ok: boolean;
  ticket?: Record<string, unknown> | null;
  error?: string;
};

type FetchActiveTicketResult = {
  ok: boolean;
  ticket?: Record<string, unknown> | null;
  error?: string;
};

type TicketResponse = { ticket?: Record<string, unknown> | null };

export const requestChargingTicket = async ({
  stationId,
  connectorType,
  chargingSpeed,
  ticketKwh,
  expectedAmountIdr,
  signal,
}: RequestChargingTicketParams): Promise<RequestChargingTicketResult> => {
  if (!stationId) {
    return { ok: false, error: i18n.t("stations.missing", { ns: "api" }) };
  }

  const payload: {
    stationId: string;
    connectorType?: ConnectorType;
    chargingSpeed?: ChargingSpeed;
    ticketKwh?: number;
    expectedAmountIdr?: number;
  } = { stationId };
  if (connectorType) {
    payload.connectorType = connectorType;
  }
  if (chargingSpeed) {
    payload.chargingSpeed = chargingSpeed;
  }
  if (Number.isFinite(ticketKwh)) {
    payload.ticketKwh = Number(ticketKwh);
  }
  if (expectedAmountIdr !== undefined) {
    payload.expectedAmountIdr = expectedAmountIdr;
  }

  const res = await apiRequest<TicketResponse>("/stations/request-ticket", {
    method: "POST",
    body: payload,
    signal,
    fallbackError: i18n.t("tickets.requestFailed", { ns: "api" }),
  });
  if (!res.ok) {
    return { ok: false, error: res.error };
  }
  return { ok: true, ticket: res.data?.ticket ?? null };
};

/** A server-computed ticket price. IDR is zero-decimal: amountIdr is whole rupiah. */
export type TicketQuote = {
  /** All of it, with the service fee. */
  amountIdr: number;
  currency: "IDR";
  exponent: 0;
  pricePerKwhIdr: number;
  serviceFeeIdr: number;
  ticketKwh: number;
  chargingSpeed: string;
  tier: string;
  /** Whether buying it leads to a page where it is paid. Otherwise nobody pays. */
  payable: boolean;
};

export const fetchActiveTicketForStation = async (
  stationId: string,
  signal?: AbortSignal
): Promise<FetchActiveTicketResult> => {
  if (!stationId) {
    return { ok: false, error: i18n.t("stations.missing", { ns: "api" }) };
  }

  const res = await apiRequest<TicketResponse>(
    `/stations/${stationId}/active-ticket`,
    {
      method: "GET",
      signal,
      fallbackError: i18n.t("tickets.loadActiveFailed", { ns: "api" }),
    }
  );
  if (!res.ok) {
    return { ok: false, error: res.error };
  }
  return { ok: true, ticket: res.data?.ticket ?? null };
};

/**
 * The authoritative price of a ticket, computed by the server from the station's
 * own rate card.
 *
 * The browser used to calculate this itself from `station.pricing`. That meant the
 * figure the user agreed to and the figure the server would charge were two
 * independent computations, free to disagree — and an admin editing the station's
 * rate in between would silently change the price after the user had seen it.
 * Nothing client-side computes an amount any more; it only asks what a size costs.
 */
export const fetchTicketQuote = async ({
  stationId,
  ticketKwh,
  chargingSpeed,
  signal,
}: {
  stationId: string;
  ticketKwh: number;
  chargingSpeed?: string | null;
  signal?: AbortSignal;
}): Promise<{ ok: boolean; quote?: TicketQuote | null; error?: string }> => {
  if (!stationId) {
    return { ok: false, error: i18n.t("stations.missing", { ns: "api" }) };
  }

  const params = new URLSearchParams({ ticketKwh: String(ticketKwh) });
  if (chargingSpeed) params.set("chargingSpeed", chargingSpeed);

  const res = await apiRequest<{ quote?: TicketQuote | null; payment?: string }>(
    `/stations/${stationId}/quote?${params.toString()}`,
    {
      method: "GET",
      signal,
      fallbackError: i18n.t("tickets.quoteFailed", { ns: "api" }),
    }
  );
  if (!res.ok) {
    return { ok: false, error: res.error };
  }
  const { quote, payment } = res.data ?? {};
  return {
    ok: true,
    quote: quote ? { ...quote, payable: payment === "MIDTRANS" } : null,
  };
};

export type CancelTicketResult =
  /** `refund` is null when nothing was paid. */
  | { ok: true; refund: "DONE" | "PENDING" | null }
  | { ok: false; error?: string };

/** Gives up a ticket that was not used. What was paid for it goes back. */
export const cancelTicketRequest = async (
  stationId: string
): Promise<CancelTicketResult> => {
  const res = await apiRequest<{ refund?: "DONE" | "PENDING" | null }>(
    "/stations/cancel-ticket",
    {
      method: "POST",
      body: { stationId },
      fallbackError: i18n.t("tickets.cancelFailed", { ns: "api" }),
    }
  );
  return res.ok
    ? { ok: true, refund: res.data?.refund ?? null }
    : { ok: false, error: res.error };
};
