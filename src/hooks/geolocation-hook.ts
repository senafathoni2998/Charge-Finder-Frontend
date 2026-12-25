import { useCallback, useRef, useState } from "react";

import i18n from "../i18n";

type LatLng = { lat: number; lng: number };

export function useGeoLocation() {
  const [loc, setLoc] = useState<LatLng | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requestId, setRequestId] = useState(0);
  // Goes up when the answer is not wanted any more.
  const cancelled = useRef(0);

  /** Asks where the person is. Answers with null, and sets `error`, when that fails. */
  const request = useCallback(
    () =>
      new Promise<LatLng | null>((resolve) => {
        const asked = cancelled.current;
        const finish = (found: LatLng | null, problem: string | null) => {
          if (asked !== cancelled.current) return resolve(null);
          if (found) setLoc(found);
          setError(problem);
          setLoading(false);
          setRequestId((prev) => prev + 1);
          resolve(found);
        };
        if (typeof navigator === "undefined" || !navigator.geolocation) {
          finish(null, i18n.t("geolocation.unsupported", { ns: "common" }));
          return;
        }
        setError(null);
        setLoading(true);
        navigator.geolocation.getCurrentPosition(
          ({ coords }) =>
            finish({ lat: coords.latitude, lng: coords.longitude }, null),
          // The browser's own message is English and meant for developers.
          () => finish(null, i18n.t("geolocation.failed", { ns: "common" })),
          { enableHighAccuracy: true, timeout: 10_000 },
        );
      }),
    [],
  );

  /** The person chose something else: whatever still comes in does not count. */
  const cancel = useCallback(() => {
    cancelled.current += 1;
    setLoading(false);
    setError(null);
  }, []);

  // Reads the location only when permission was given before, so that opening a page
  // never greets people with the browser's permission question.
  const requestIfAllowed = useCallback(async () => {
    try {
      const { state } = await navigator.permissions.query({
        name: "geolocation",
      });
      if (state === "granted") void request();
    } catch {
      // Older browsers cannot tell. Wait until the person asks for something that
      // needs their location.
    }
  }, [request]);

  return { loc, loading, error, request, requestIfAllowed, cancel, requestId };
}
