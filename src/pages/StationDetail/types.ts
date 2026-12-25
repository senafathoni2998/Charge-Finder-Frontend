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
};
