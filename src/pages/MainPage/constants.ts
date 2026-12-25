import type { Availability, ConnectorType } from "../../models/model";

// Connector filter options shown in the sidebar.
export const CONNECTOR_OPTIONS: ConnectorType[] = ["CCS2", "Type2", "CHAdeMO"];

export const DRAWER_WIDTH = 380;

// The widest search the distance filter allows.
export const MAX_RADIUS_KM = 50;

// The availability filter, in the order the stations are sorted.
export const STATUS_OPTIONS: { value: Availability; labelKey: string }[] = [
  { value: "AVAILABLE", labelKey: "common:status.available" },
  { value: "BUSY", labelKey: "common:status.busy" },
  { value: "OFFLINE", labelKey: "common:status.offline" },
];
