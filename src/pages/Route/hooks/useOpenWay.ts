import { useCallback } from "react";
import { useNavigate } from "react-router";
import { buildMapsUrl, wayTo } from "../place";

/**
 * Opens the way to a station. Without a connection that is Google Maps, as nobody here can
 * work out a way then, and the page for it may not be on the phone yet.
 */
export function useOpenWay() {
  const navigate = useNavigate();
  return useCallback(
    (station: Parameters<typeof wayTo>[0]) => {
      if (!navigator.onLine) {
        window.open(buildMapsUrl(station), "_blank", "noopener,noreferrer");
        return;
      }
      const { to, state } = wayTo(station);
      void navigate(to, { state });
    },
    [navigate],
  );
}
