import { useEffect, useState } from "react";
import { fetchStations } from "../api/stations";
import type { Station } from "../models/model";

// How soon to ask again after the server did not answer.
const RETRY_MS = 30_000;

/**
 * The sample where one of the driver's cars is charging. The cars do not say where they
 * are, but in the list of samples that one is marked.
 */
export function useChargingStation(charging: boolean): Station | null {
  const [station, setStation] = useState<Station | null>(null);

  useEffect(() => {
    if (!charging) return;
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout>;
    const ask = async () => {
      const { ok, stations } = await fetchStations({
        kind: "sample",
        fresh: true,
        signal,
      });
      if (signal.aborted) return;
      if (ok)
        setStation(stations.find((sample) => sample.isChargingHere) ?? null);
      else timer = setTimeout(() => void ask(), RETRY_MS);
    };
    void ask();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [charging]);

  return charging ? station : null;
}
