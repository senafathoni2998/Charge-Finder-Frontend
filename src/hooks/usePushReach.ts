import { useEffect, useState } from "react";
import { fetchPushKey } from "../api/push";
import { getNotificationPermission } from "../utils/notifications";
import { isPushPossible } from "../utils/push";

/**
 * Where the news of a charge can arrive: also while the app is closed ("anywhere"), only
 * on the page that is open ("here"), or nowhere but in the page itself ("blocked").
 */
export function usePushReach(): "anywhere" | "here" | "blocked" {
  const [hasKey, setHasKey] = useState(false);
  useEffect(() => {
    if (!isPushPossible()) return;
    let stillHere = true;
    void fetchPushKey().then(({ key }) => {
      if (stillHere) setHasKey(key !== null);
    });
    return () => {
      stillHere = false;
    };
  }, []);
  if (getNotificationPermission() === "denied") return "blocked";
  return hasKey ? "anywhere" : "here";
}
