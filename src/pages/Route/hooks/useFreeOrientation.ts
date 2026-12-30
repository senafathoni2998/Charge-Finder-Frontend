import { useEffect } from "react";

type Orientation = {
  lock?: (orientation: "any") => Promise<void>;
  unlock?: () => void;
};

/**
 * Lets the phone lie on its side. On the home screen the app only stands up, as the
 * manifest says, but in a car the holder decides.
 */
export function useFreeOrientation() {
  useEffect(() => {
    const orientation = window.screen?.orientation as Orientation | undefined;
    // Browsers refuse this in a tab, where the phone turns the page anyway.
    orientation?.lock?.("any").catch(() => {});
    return () => {
      try {
        orientation?.unlock?.();
      } catch {
        // Nothing was locked.
      }
    };
  }, []);
}
