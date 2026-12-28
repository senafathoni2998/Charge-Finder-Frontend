import { updateStation } from "../../api/adminStations";
import { fetchStationAvailability } from "../../api/stations";
import type { StationFormValues } from "../../forms/schemas";
import type { Station } from "../../models/model";
import type { StationPhotoChange } from "../AddStation/components/StationPhoto";
import { buildStationChanges, withFreePorts } from "./utils";

/** Saves what the form changed. It has checked the values already. */
export const updateStationRequest = async (
  station: Station,
  values: StationFormValues,
  photo: StationPhotoChange,
): Promise<{ ok: boolean; error?: string }> => {
  let changes = buildStationChanges(station, values);
  if (changes.connectors) {
    // They are stored in one piece, and people may have plugged in or left since the
    // form was opened. A count that is wrong now stays wrong.
    const now = await fetchStationAvailability(station.id);
    if (!now.availability) return { ok: false, error: now.error };
    changes = buildStationChanges(
      station,
      withFreePorts(station, values, now.availability.connectors),
    );
  }
  return updateStation(station.id, changes, {
    image: photo.file,
    removeFeaturedImage: photo.remove,
  });
};
