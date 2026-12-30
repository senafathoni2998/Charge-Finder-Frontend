import { useEffect, useRef, useState } from "react";
import type { Fix } from "../guidance";

const REFUSED = 1;
const STALE_MS = 5000;
const MOST_STALE = 3;

const known = (value: number | null | undefined): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

/**
 * Tells where the phone is, for as long as it is `active`. Answers whether that is not
 * possible at all. A phone without a signal says nothing for a while, which is no refusal.
 */
export function useWatchPosition(active: boolean, onFix: (fix: Fix) => void): boolean {
  const [isRefused, setIsRefused] = useState(false);
  const latest = useRef(onFix);
  useEffect(() => {
    latest.current = onFix;
  });

  // How long ago a position was measured, by the clock here, at best. The phone's clock can
  // be wrong, so only a position that takes longer than the others is an old one.
  const delay = useRef({ least: Infinity, stale: 0 });

  const isMissing = typeof navigator === "undefined" || !navigator.geolocation;
  useEffect(() => {
    if (!active || isMissing) return;
    const { geolocation } = navigator;
    const start = () =>
      geolocation.watchPosition(
        ({ coords, timestamp }) => {
          setIsRefused(false);
          const taken = Date.now() - timestamp;
          const { least, stale } = delay.current;
          // After the phone was locked the first one can be from before that. When they all
          // are "old", somebody set the clock.
          if (taken > least + STALE_MS && stale < MOST_STALE) {
            delay.current.stale += 1;
            return;
          }
          delay.current = { least: stale ? taken : Math.min(least, taken), stale: 0 };
          latest.current({
            lat: coords.latitude,
            lng: coords.longitude,
            accuracy: coords.accuracy,
            speed: known(coords.speed),
            heading: known(coords.heading),
            at: timestamp,
          });
        },
        ({ code }) => {
          if (code === REFUSED) setIsRefused(true);
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 },
      );
    let watch = start();
    // Some phones send nothing any more after they were locked.
    const onVisibility = () => {
      if (document.visibilityState !== "visible") return;
      geolocation.clearWatch(watch);
      watch = start();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      geolocation.clearWatch(watch);
    };
  }, [active, isMissing]);

  return isMissing || isRefused;
}
