const DEMO_HINT_SEEN = "cf_demo_hint_seen";

// Whether the one-time "these are demo stations" hint has already been shown.
export const hasSeenDemoHint = (): boolean => {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(DEMO_HINT_SEEN) === "1";
  } catch {
    return true;
  }
};

// Records that the demo-station hint has been shown (so it never nags again).
export const markDemoHintSeen = () => {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DEMO_HINT_SEEN, "1");
  } catch {
    // ignore
  }
};
