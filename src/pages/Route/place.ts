/** Where somebody wants to go. */
export type Place = {
  lat: number;
  lng: number;
  name: string;
  /** Only when it is a station. */
  stationId?: string;
  isReal?: boolean;
};

/**
 * Leads to the way to a station. What is known of it goes along: without a connection the
 * station cannot be loaded, and Google Maps can still be opened.
 */
export const wayTo = ({
  id,
  lat,
  lng,
  name,
}: {
  id: string;
  lat: number;
  lng: number;
  name: string;
}) => ({ to: `/station/${id}/route`, state: { to: { lat, lng, name } } });

/** Directions to a place in Google Maps, which also knows where the traffic jams are. */
export const buildMapsUrl = ({ lat, lng }: Pick<Place, "lat" | "lng">) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

/**
 * A place that was passed on from another page. It is not in the address, because it can be
 * where somebody lives, and addresses are shared, remembered and counted.
 */
export const readPlace = (state: unknown): Place | null => {
  const { lat, lng, name } = ((state as { to?: unknown } | null)?.to ?? {}) as Partial<Place>;
  return Number.isFinite(lat) && Number.isFinite(lng) && typeof name === "string"
    ? { lat: lat!, lng: lng!, name }
    : null;
};
