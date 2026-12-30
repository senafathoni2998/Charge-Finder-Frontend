import i18n from "../i18n";
import { apiRequest } from "./client";

type LatLng = { lat: number; lng: number };

/** How a step looks. The names are the server's, in services/directions.ts. */
export type StepKind =
  | "start"
  | "arrive"
  | "straight"
  | "slightRight"
  | "right"
  | "sharpRight"
  | "uturnRight"
  | "uturnLeft"
  | "sharpLeft"
  | "left"
  | "slightLeft"
  | "keepRight"
  | "keepLeft"
  | "merge"
  | "roundabout"
  | "roundaboutExit"
  | "ferry";

export type Step = {
  kind: StepKind;
  /** The point of the line where it begins. */
  at: number;
  /** From here to the next step. */
  km: number;
  seconds: number;
  /** On the screen. */
  text: string;
  /** Spoken well before it, right before it, and after it. The last one can be empty. */
  early: string;
  now: string;
  after: string;
};

export type Directions = {
  km: number;
  minutes: number;
  toll: boolean;
  ferry: boolean;
  /** An encoded polyline, with six digits after the point. */
  line: string;
  steps: Step[];
};

export type DirectionsResult =
  | { ok: true; directions: Directions }
  | { ok: false; status: number; error: string };

/** How to drive from one place to another. `heading` is for a car that is driving. */
export const fetchDirections = async (
  from: LatLng,
  to: LatLng,
  { heading, signal }: { heading?: number | null; signal?: AbortSignal } = {},
): Promise<DirectionsResult> => {
  const fallbackError = i18n.t("directions.failed", { ns: "api" });
  const res = await apiRequest<{ directions?: Directions }>("/directions", {
    method: "POST",
    body: {
      from: { lat: from.lat, lng: from.lng },
      to: { lat: to.lat, lng: to.lng },
      ...(typeof heading === "number" && { heading }),
      language: i18n.resolvedLanguage,
    },
    signal,
    fallbackError,
  });
  if (!res.ok) return { ok: false, status: res.status, error: res.error };
  return res.data.directions
    ? { ok: true, directions: res.data.directions }
    : { ok: false, status: res.status, error: fallbackError };
};
