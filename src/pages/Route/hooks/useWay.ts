import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchDirections, type Directions } from "../../../api/directions";
import { useGeoLocation } from "../../../hooks/geolocation-hook";

/** The way, where it was asked for, and when. */
export type FoundWay = {
  directions: Directions;
  from: { lat: number; lng: number };
  foundAt: number;
};

export type Way =
  | { kind: "locating" | "asking" }
  /** Nobody knows where the person is, or how to get there. */
  | { kind: "noPosition" | "failed"; error: string }
  | ({ kind: "found" } & FoundWay);

type Answer = { request: string; way: Way };

/** The way from where the person is now, in the language of the app. */
export function useWay({ lat, lng }: { lat: number; lng: number }) {
  const { i18n } = useTranslation();
  const { request: locate, error } = useGeoLocation();
  const [attempt, setAttempt] = useState(0);
  const [answer, setAnswer] = useState<Answer | null>(null);
  // The sentences are the server's, so another language is another question.
  const request = [lat, lng, i18n.resolvedLanguage, attempt].join();

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const show = (way: Way) => {
      if (!signal.aborted) setAnswer({ request, way });
    };
    void (async () => {
      const from = await locate();
      if (!from) return show({ kind: "noPosition", error: "" });
      show({ kind: "asking" });
      if (signal.aborted) return;
      const result = await fetchDirections(from, { lat, lng }, { signal });
      show(
        result.ok
          ? { kind: "found", directions: result.directions, from, foundAt: Date.now() }
          : { kind: "failed", error: result.error },
      );
    })();
    return () => controller.abort();
  }, [lat, lng, locate, request]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  // An answer to an earlier question is not shown for this one.
  const way: Way = answer?.request === request ? answer.way : { kind: "locating" };
  return {
    way: way.kind === "noPosition" ? { ...way, error: error ?? "" } : way,
    retry,
  };
}
