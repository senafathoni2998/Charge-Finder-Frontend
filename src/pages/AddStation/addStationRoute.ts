import { createStation, type NewPicture } from "../../api/adminStations";
import type { StationFormValues } from "../../forms/schemas";
import { buildStationPayload } from "./stationFormUtils";

/** Creates a station from the form, which has checked the values already. */
export const createStationRequest = (
  values: StationFormValues,
  picture: NewPicture | null = null,
) => createStation(buildStationPayload(values), picture);
