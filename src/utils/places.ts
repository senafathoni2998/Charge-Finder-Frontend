/** A place on the map, with its address if somebody or something knows it. */
export type Point = { lat: number; lng: number; label?: string };

/** The two parts of a full address that say where it is: "Kota Bandung, Jawa Barat". */
export const shortPlace = (address: string): string =>
  address
    .split(",")
    .map((part) => part.trim())
    // House numbers, postcodes and RT/RW numbers say nothing on their own.
    .filter((part) => part && !/^(R[TW]\s*)?\d+$/i.test(part))
    .slice(0, 2)
    .join(", ") || address;

export const pointLabel = (point: Point): string =>
  point.label?.trim()
    ? shortPlace(point.label)
    : `${point.lat.toFixed(4)}, ${point.lng.toFixed(4)}`;

/** Reads "-6.9175, 107.6191", which is how maps apps copy a point. */
export const parseCoords = (text: string): Point | null => {
  const match = text
    .trim()
    .match(/^\(?(-?\d+(?:\.\d+)?)(?:\s*[,;]\s*|\s+)(-?\d+(?:\.\d+)?)\)?$/);
  if (!match) return null;
  const [lat, lng] = [Number(match[1]), Number(match[2])];
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
};
