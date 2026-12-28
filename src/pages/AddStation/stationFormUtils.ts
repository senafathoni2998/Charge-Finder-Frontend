import type { DefaultValues } from "react-hook-form";
import type { StationFormValues } from "../../forms/schemas";
import type { ConnectorType, Station } from "../../models/model";
import { parsePrice } from "../../utils/price";
import { CONNECTOR_OPTIONS } from "../MainPage/constants";

type EditableFields =
  | "name"
  | "address"
  | "status"
  | "lat"
  | "lng"
  | "connectors"
  | "pricing"
  | "amenities"
  | "notes"
  | "lastUpdatedISO";

/** What the server stores of a station form. */
export type StationFormPayload = Pick<Station, EditableFields>;

/** What a station can ask next to its price per kWh. */
export const OPTIONAL_PRICES = [
  "fastPerKwh",
  "ultraFastPerKwh",
  "fastServiceFee",
  "ultraFastServiceFee",
  "perMinute",
] as const;

export type OptionalPrice = (typeof OPTIONAL_PRICES)[number];

/** The same, with only the fields that change. Null forgets a price. */
export type StationChanges = Partial<Omit<StationFormPayload, "pricing">> & {
  pricing?: Omit<Station["pricing"], OptionalPrice> & {
    [price in OptionalPrice]?: number | null;
  };
};

export const createDefaultConnector = (
  type: ConnectorType = CONNECTOR_OPTIONS[0],
): StationFormValues["connectors"][number] => ({
  type,
  powerKW: "50",
  ports: "2",
  availablePorts: "2",
});

export const createEmptyStationDefaults =
  (): DefaultValues<StationFormValues> => ({
    name: "",
    status: "AVAILABLE",
    address: "",
    connectors: [createDefaultConnector()],
    pricing: {
      currency: "IDR",
      perKwh: "",
      fastPerKwh: "",
      ultraFastPerKwh: "",
      fastServiceFee: "",
      ultraFastServiceFee: "",
      perMinute: "",
      parkingFee: "",
    },
    amenities: "",
    notes: "",
  });

const optionalPrice = (text: string) =>
  text.trim() ? parsePrice(text) : undefined;

/** Turns what was typed into what the server stores. The form has checked it already. */
export const buildStationPayload = (
  values: StationFormValues,
): StationFormPayload => ({
  name: values.name.trim(),
  address: values.address.trim(),
  status: values.status,
  lat: values.place.lat,
  lng: values.place.lng,
  connectors: values.connectors.map((connector) => ({
    type: connector.type,
    powerKW: Number(connector.powerKW),
    ports: Number(connector.ports),
    availablePorts: Number(connector.availablePorts),
  })),
  pricing: {
    currency: values.pricing.currency,
    perKwh: parsePrice(values.pricing.perKwh),
    fastPerKwh: optionalPrice(values.pricing.fastPerKwh),
    ultraFastPerKwh: optionalPrice(values.pricing.ultraFastPerKwh),
    fastServiceFee: optionalPrice(values.pricing.fastServiceFee),
    ultraFastServiceFee: optionalPrice(values.pricing.ultraFastServiceFee),
    perMinute: optionalPrice(values.pricing.perMinute),
    parkingFee: values.pricing.parkingFee.trim() || undefined,
  },
  amenities: values.amenities
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean),
  notes: values.notes.trim(),
  lastUpdatedISO: new Date().toISOString(),
});

/**
 * The same fields as multipart form data, for a request that carries a photo. The
 * server's normalizeStationBody turns the JSON parts back into what they were.
 */
export const buildStationFormData = (fields: StationChanges): FormData => {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    form.append(key, typeof value === "string" ? value : JSON.stringify(value));
  }
  return form;
};
