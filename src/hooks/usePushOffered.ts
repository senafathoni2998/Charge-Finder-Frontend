import { useEffect, useState } from "react";
import { fetchPushKey } from "../api/push";
import { isPushPossible } from "../utils/push";

/** Whether notifications can reach this browser while the app is closed. */
export function usePushOffered(): boolean {
  const [offered, setOffered] = useState(false);
  useEffect(() => {
    if (!isPushPossible()) return;
    let stillHere = true;
    void fetchPushKey().then((key) => {
      if (stillHere) setOffered(key !== null);
    });
    return () => {
      stillHere = false;
    };
  }, []);
  return offered;
}
