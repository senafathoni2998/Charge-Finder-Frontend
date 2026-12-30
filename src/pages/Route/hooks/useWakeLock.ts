import { useEffect, useState } from "react";

/** Keeps the screen on while it is `active`. Answers whether that works. */
export function useWakeLock(active: boolean): boolean {
  const [isKept, setIsKept] = useState(false);

  useEffect(() => {
    if (!active || !navigator.wakeLock) return;
    let isOver = false;
    let lock: WakeLockSentinel | null = null;

    const keep = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const found = await navigator.wakeLock.request("screen");
        if (isOver) return void found.release();
        lock = found;
        setIsKept(true);
        found.addEventListener("release", () => setIsKept(false));
      } catch {
        // The battery is low, or the phone does not want to.
        setIsKept(false);
      }
    };
    void keep();
    // The browser lets go by itself as soon as the app is out of sight.
    const onVisibility = () => void keep();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      isOver = true;
      document.removeEventListener("visibilitychange", onVisibility);
      void lock?.release();
      setIsKept(false);
    };
  }, [active]);

  return isKept;
}
