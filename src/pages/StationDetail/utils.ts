import i18n from "../../i18n";
import { isReal } from "../../utils/stations";
import type { Station } from "./types";

type Shared = Pick<Station, "id" | "name" | "address" | "source">;

/**
 * What is passed on when someone shares a station: its page in this app. Whoever gets a
 * sample should not drive there.
 */
export const getSharePayload = (station: Shared) => {
  const place = [station.name, station.address].filter(Boolean).join(", ");
  return {
    title: station.name,
    text: isReal(station)
      ? place
      : i18n.t("shareDialog.sample", { ns: "stationDetail", place }),
    url: `${window.location.origin}/station/${station.id}`,
  };
};

/** Opens the share menu of the device, or does something else where there is none. */
export const shareStation = async (
  station: Shared,
  otherwise: () => void,
): Promise<void> => {
  if (!navigator.share) return otherwise();
  try {
    await navigator.share(getSharePayload(station));
  } catch (error) {
    // Closing the share menu ends up here too, and needs no second one.
    if ((error as Error)?.name !== "AbortError") otherwise();
  }
};
