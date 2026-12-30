import type { Station, StationPicture } from "../models/model";
import i18n from "../i18n";
import { apiRequest } from "./client";
import {
  buildStationFormData,
  type StationChanges,
  type StationFormPayload,
} from "../pages/AddStation/stationFormUtils";
import { isAllowedImageType, MAX_IMAGE_UPLOAD_BYTES } from "../utils/assets";

type StationMutationResult = {
  ok: boolean;
  station: Station | null;
  error?: string;
};

/** A photo in the two sizes that the server keeps: for the page and for lists. */
export type NewPicture = { picture: File; thumb: File };

// The same rules as at the server, so that a file it would refuse is not sent at all.
// Answers what is wrong, or null.
const problemWith = ({ picture, thumb }: NewPicture): string | null => {
  for (const image of [picture, thumb]) {
    if (!isAllowedImageType(image)) {
      return i18n.t("stations.imageInvalidType", { ns: "api" });
    }
    if (image.size > MAX_IMAGE_UPLOAD_BYTES) {
      return i18n.t("stations.imageTooLarge", { ns: "api" });
    }
  }
  return null;
};

type StationDeleteResult = {
  ok: boolean;
  error?: string;
};

type StationResponse = { station?: Station; data?: Station };

// Creates a new station using admin credentials. With a photo the request is multipart,
// and its fields are JSON-encoded.
export const createStation = async (
  payload: StationFormPayload,
  picture?: NewPicture | null
): Promise<StationMutationResult> => {
  const fallbackError = i18n.t("stations.createFailed", { ns: "api" });

  let body: unknown = payload;
  if (picture) {
    const problem = problemWith(picture);
    if (problem) return { ok: false, station: null, error: problem };
    const form = buildStationFormData(payload);
    form.append("picture", picture.picture);
    form.append("thumb", picture.thumb);
    body = form;
  }

  const res = await apiRequest<StationResponse>("/stations/add-station", {
    method: "POST",
    body,
    fallbackError,
  });
  if (!res.ok) {
    return { ok: false, station: null, error: res.error };
  }
  const station = (res.data?.station ?? res.data?.data ?? null) as Station | null;
  return { ok: true, station };
};

// Changes the given fields of a station using admin credentials. The server keeps the
// others.
export const updateStation = async (
  stationId: string,
  changes: StationChanges
): Promise<StationMutationResult> => {
  if (!stationId) {
    return {
      ok: false,
      station: null,
      error: i18n.t("stations.idMissing", { ns: "api" }),
    };
  }

  const res = await apiRequest<StationResponse>("/stations/update-station", {
    method: "PATCH",
    body: { ...changes, stationId },
    fallbackError: i18n.t("stations.updateFailed", { ns: "api" }),
  });
  if (!res.ok) {
    return { ok: false, station: null, error: res.error };
  }
  const station = (res.data?.station ?? res.data?.data ?? null) as Station | null;
  return { ok: true, station };
};

// Closes a real station, or opens it again. The rest about it comes from Open Charge Map.
export const setStationClosed = async (
  stationId: string,
  closed: boolean
): Promise<StationMutationResult> => {
  const res = await apiRequest<StationResponse>(
    `/stations/${encodeURIComponent(stationId)}/closed`,
    {
      method: "PATCH",
      body: { closed },
      fallbackError: i18n.t("stations.updateFailed", { ns: "api" }),
    }
  );
  return res.ok
    ? { ok: true, station: res.data?.station ?? null }
    : { ok: false, station: null, error: res.error };
};

/** With all photos that the station has afterwards. */
export type PicturesResult =
  | { ok: true; pictures: StationPicture[] }
  | { ok: false; error?: string };

const requestPictures = async (
  method: "POST" | "PATCH" | "DELETE",
  [stationId, pictureId]: [string, string?],
  body?: FormData | object
): Promise<PicturesResult> => {
  const address = ["stations", stationId, "pictures", pictureId]
    .flatMap((part) => (part ? [encodeURIComponent(part)] : []))
    .join("/");
  const res = await apiRequest<{ pictures: StationPicture[] }>(`/${address}`, {
    method,
    body,
    fallbackError: i18n.t("stations.photosFailed", { ns: "api" }),
  });
  return res.ok
    ? { ok: true, pictures: res.data.pictures }
    : { ok: false, error: res.error };
};

/** Adds a photo to a station, a sample or a real one, after those it has. */
export const addStationPicture = async (
  stationId: string,
  picture: NewPicture,
  label = ""
): Promise<PicturesResult> => {
  const problem = problemWith(picture);
  if (problem) return { ok: false, error: problem };
  const form = new FormData();
  form.append("picture", picture.picture);
  form.append("thumb", picture.thumb);
  if (label.trim()) form.append("label", label.trim());
  return requestPictures("POST", [stationId], form);
};

/** Makes a photo the first one, or gives it another caption. An empty one takes it away. */
export const changeStationPicture = (
  stationId: string,
  pictureId: string,
  change: { first: true } | { label: string }
): Promise<PicturesResult> =>
  requestPictures("PATCH", [stationId, pictureId], change);

export const removeStationPicture = (
  stationId: string,
  pictureId: string
): Promise<PicturesResult> => requestPictures("DELETE", [stationId, pictureId]);

// Deletes a station using admin credentials.
export const deleteStation = async (
  stationId: string,
  signal?: AbortSignal
): Promise<StationDeleteResult> => {
  if (!stationId) {
    return { ok: false, error: i18n.t("stations.idMissing", { ns: "api" }) };
  }

  const res = await apiRequest("/stations/delete-station", {
    method: "DELETE",
    body: { stationId },
    signal,
    fallbackError: i18n.t("stations.deleteFailed", { ns: "api" }),
  });
  if (!res.ok) {
    return { ok: false, error: res.error };
  }
  return { ok: true };
};

type PriceField =
  | "perKwh"
  | "fastPerKwh"
  | "ultraFastPerKwh"
  | "fastServiceFee"
  | "ultraFastServiceFee";

/** Something about a station that is probably wrong. The server decides what is. */
export type StationIssue =
  | {
      kind: "reportedBroken";
      bad: number;
      people: number;
      latest: string;
      notes: string[];
    }
  | { kind: "closedReserved"; reservations: number; first: string }
  | { kind: "closedInUse"; cars: number }
  | { kind: "abroad"; lat: number; lng: number }
  | { kind: "notOnMap" }
  | { kind: "price"; field: PriceField; amount: number }
  | { kind: "serviceFee"; field: PriceField; amount: number; most: number }
  | {
      kind: "freePorts";
      connectorType: string;
      recorded: number;
      possible: number;
    }
  | { kind: "looksFull"; since: string }
  | { kind: "power"; connectorType: string; powerKW: number }
  | { kind: "twin"; address: string; distanceKm: number };

export type StationWithIssues = Pick<Station, "id" | "name" | "address"> & {
  issues: StationIssue[];
  /** It is really there, so all that an admin can do is close it. */
  real?: boolean;
  /** Only said of a real one. */
  closed?: boolean;
};

type StationIssues = {
  /** How many stations were looked at, and how many of them have something odd. */
  checked: number;
  found: number;
  /** The worst first, and not always all of them. */
  stations: StationWithIssues[];
};

export type StationIssuesResult = StationIssues & { ok: boolean; error?: string };

export const fetchStationIssues = async (
  signal?: AbortSignal
): Promise<StationIssuesResult> => {
  const res = await apiRequest<StationIssues>("/admin/station-issues", {
    signal,
    fallbackError: i18n.t("stations.issuesFailed", { ns: "api" }),
  });
  return res.ok
    ? { ok: true, ...res.data }
    : { ok: false, checked: 0, found: 0, stations: [], error: res.error };
};
