import type { ChargingSpeed, ConnectorType } from "../../models/model";

export type { Station, StationPricing } from "../../models/model";

export type ChargingStatus = "idle" | "charging" | "done";

export type Ticket = {
  id: string;
  purchasedAt: string;
  chargingStatus: ChargingStatus;
  /** Agreed when the ticket was bought. Null when the server did not say. */
  kwh: number | null;
  speed: ChargingSpeed | null;
  amountIdr: number | null;
  connectorType: ConnectorType | null;
  /** Null when nobody pays for it, or it is in use. */
  payment: TicketPayment | null;
};

export type TicketPayment = {
  /** It can be used once it is paid. */
  isPaid: boolean;
  /** Where to pay it, until `expiresAt`. */
  url: string | null;
  expiresAt: string | null;
};
