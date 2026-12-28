import type { Station } from "../models/model";
import i18n from "../i18n";
import { apiRequest } from "./client";
import {
  buildStationFormData,
  type StationChanges,
  type StationFormPayload,
} from "../pages/AddStation/stationFormUtils";
import { isAllowedImageType, MAX_IMAGE_UPLOAD_BYTES } from "../utils/assets";

// Feature-image upload options shared by create/update. When `image` is set (or
// `removeFeaturedImage` on update), the request is sent as multipart FormData;
// otherwise the classic JSON path is used.
type StationImageOptions = {
  image?: File | null;
  removeFeaturedImage?: boolean;
  signal?: AbortSignal;
};

type StationMutationResult = {
  ok: boolean;
  station: Station | null;
  error?: string;
};

// Validates a to-be-uploaded feature image against the same MIME/size rules the
// backend enforces, so the user gets an instant, localized error. Returns an error
// message, or null when the file is acceptable.
const validateFeatureImage = (image: File): string | null => {
  if (!isAllowedImageType(image)) {
    return i18n.t("stations.imageInvalidType", { ns: "api" });
  }
  if (image.size > MAX_IMAGE_UPLOAD_BYTES) {
    return i18n.t("stations.imageTooLarge", { ns: "api" });
  }
  return null;
};

type StationDeleteResult = {
  ok: boolean;
  error?: string;
};

type StationResponse = { station?: Station; data?: Station };

// Creates a new station using admin credentials. When `options.image` is provided
// the request is multipart (feature image + JSON-encoded fields); otherwise JSON.
export const createStation = async (
  payload: StationFormPayload,
  options: StationImageOptions = {}
): Promise<StationMutationResult> => {
  const { image, signal } = options;
  const fallbackError = i18n.t("stations.createFailed", { ns: "api" });

  let body: unknown = payload;
  if (image) {
    const imageError = validateFeatureImage(image);
    if (imageError) {
      return { ok: false, station: null, error: imageError };
    }
    const form = buildStationFormData(payload);
    form.append("featuredImage", image);
    body = form;
  }

  const res = await apiRequest<StationResponse>("/stations/add-station", {
    method: "POST",
    body,
    signal,
    fallbackError,
  });
  if (!res.ok) {
    return { ok: false, station: null, error: res.error };
  }
  const station = (res.data?.station ?? res.data?.data ?? null) as Station | null;
  return { ok: true, station };
};

// Changes the given fields of a station using admin credentials. The server keeps the
// others. A new `options.image` replaces the feature image; `options.removeFeaturedImage`
// clears it. Either triggers a multipart request; without them the classic JSON path is
// used.
export const updateStation = async (
  stationId: string,
  changes: StationChanges,
  options: StationImageOptions = {}
): Promise<StationMutationResult> => {
  if (!stationId) {
    return {
      ok: false,
      station: null,
      error: i18n.t("stations.idMissing", { ns: "api" }),
    };
  }

  const { image, removeFeaturedImage, signal } = options;
  const fallbackError = i18n.t("stations.updateFailed", { ns: "api" });

  let body: unknown = { ...changes, stationId };
  if (image || removeFeaturedImage) {
    if (image) {
      const imageError = validateFeatureImage(image);
      if (imageError) {
        return { ok: false, station: null, error: imageError };
      }
    }
    const form = buildStationFormData(changes);
    form.append("stationId", stationId);
    if (image) {
      form.append("featuredImage", image);
    }
    if (removeFeaturedImage) {
      form.append("removeFeaturedImage", "true");
    }
    body = form;
  }

  const res = await apiRequest<StationResponse>("/stations/update-station", {
    method: "PATCH",
    body,
    signal,
    fallbackError,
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
