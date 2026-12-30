import { useCallback, useEffect, useState } from "react";
import { fetchStationById } from "../../../api/stations";
import type { Station } from "../types";

type Loaded = {
  /** The request this answers. */
  request: string;
  station: Station | null;
  problem: "notFound" | "loadFailed" | null;
};

/**
 * Loads one station. `refresh` updates it in place after something changed on the
 * server, `change` does so with what the server said already, and `retry` starts over
 * after a failure.
 */
export function useStationData(stationId: string | undefined) {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const request = `${stationId}/${attempt}`;

  useEffect(() => {
    if (!stationId) return;
    const controller = new AbortController();
    void fetchStationById(stationId, { signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      const station = result.ok ? result.station : null;
      setLoaded({
        request,
        station,
        problem: station ? null : result.notFound ? "notFound" : "loadFailed",
      });
    });
    return () => controller.abort();
  }, [request, stationId]);

  const refresh = useCallback(async () => {
    if (!stationId) return;
    // The browser's own copy may be from before the change.
    const { ok, station } = await fetchStationById(stationId, { fresh: true });
    if (ok && station) setLoaded({ request, station, problem: null });
  }, [request, stationId]);

  const change = useCallback(
    (part: Partial<Station>) =>
      setLoaded((now) =>
        now?.station ? { ...now, station: { ...now.station, ...part } } : now,
      ),
    [],
  );

  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  // An answer to an earlier request, such as the station before this one, is not
  // shown for the current one.
  const current = loaded?.request === request ? loaded : null;

  return {
    loading: Boolean(stationId) && !current,
    station: current?.station ?? null,
    problem: stationId ? (current?.problem ?? null) : ("notFound" as const),
    refresh,
    change,
    retry,
  };
}
