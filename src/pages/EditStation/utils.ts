import type { StationFormValues } from "../../forms/schemas";
import type { Connector, Station } from "../../models/model";
import { formatPrice } from "../../utils/price";
import {
  buildStationPayload,
  createDefaultConnector,
  OPTIONAL_PRICES,
  type StationChanges,
} from "../AddStation/stationFormUtils";

/** The station as the form shows it. */
export const buildEditStationDefaults = (
  station: Station,
): StationFormValues => {
  const { pricing } = station;
  const price = (value: number | null | undefined) =>
    value == null ? "" : formatPrice(value);
  // A faster price that is no different says nothing, and would stay behind when the
  // normal price changes.
  const faster = (value: number | null | undefined, slower?: number) =>
    value === slower ? "" : price(value);

  return {
    name: station.name,
    // Only a real station can be UNKNOWN, and those have no form.
    status: station.status === "UNKNOWN" ? "OFFLINE" : station.status,
    place: { lat: station.lat, lng: station.lng },
    address: station.address,
    connectors: station.connectors.length
      ? station.connectors.map((connector, original) => ({
          original,
          type: connector.type,
          powerKW: String(connector.powerKW),
          ports: String(connector.ports),
          availablePorts: String(connector.availablePorts),
        }))
      : [createDefaultConnector()],
    pricing: {
      currency: pricing.currency || "IDR",
      perKwh: price(pricing.perKwh),
      fastPerKwh: faster(pricing.fastPerKwh, pricing.perKwh),
      ultraFastPerKwh: faster(
        pricing.ultraFastPerKwh,
        pricing.fastPerKwh ?? pricing.perKwh,
      ),
      fastServiceFee: price(pricing.fastServiceFee),
      ultraFastServiceFee: price(pricing.ultraFastServiceFee),
      perMinute: price(pricing.perMinute),
      parkingFee: pricing.parkingFee ?? "",
    },
    amenities: station.amenities?.join(", ") ?? "",
    notes: station.notes ?? "",
  };
};

/** The form, with the ports that are free now wherever nobody typed another number. */
export const withFreePorts = (
  station: Station,
  values: StationFormValues,
  now: Connector[],
): StationFormValues => ({
  ...values,
  connectors: values.connectors.map((connector) => {
    const { original = -1, ports, availablePorts } = connector;
    const before = station.connectors[original];
    const current = now[original];
    if (!before || !current || Number(availablePorts) !== before.availablePorts) {
      return connector;
    }
    const free = Math.min(current.availablePorts ?? 0, Number(ports));
    return { ...connector, availablePorts: String(free) };
  }),
});

/**
 * What the form changes about a station. The server keeps the rest, such as how many
 * ports are free: that number goes up and down while the form is open.
 */
export const buildStationChanges = (
  station: Station,
  values: StationFormValues,
): StationChanges => {
  const before = buildStationPayload(buildEditStationDefaults(station));
  const after = buildStationPayload(values);
  const changes: StationChanges = Object.fromEntries(
    Object.entries(after).filter(
      ([key, value]) =>
        JSON.stringify(value) !==
        JSON.stringify(before[key as keyof typeof before]),
    ),
  );

  if (changes.pricing) {
    // The server keeps every price that is left out too, so an emptied one is sent.
    const had = station.pricing;
    const pricing: StationChanges["pricing"] = { ...after.pricing };
    for (const name of OPTIONAL_PRICES) {
      if (had[name] != null) pricing[name] ??= null;
    }
    if (had.parkingFee != null) pricing.parkingFee ??= "";
    changes.pricing = pricing;
  }
  return { ...changes, lastUpdatedISO: after.lastUpdatedISO };
};
