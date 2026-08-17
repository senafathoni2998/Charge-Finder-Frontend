import { useState } from "react";
import { buildMapsUrl, getSharePayload } from "../utils";
import type { Station } from "../types";

/**
 * Share / open-in-maps state for a station.
 *
 * The report half is gone: it used to hold a type + note and a submitReport that
 * discarded both. Fault reporting is now a real check-in (components/CheckInDialog
 * + api/checkIns) that reaches an endpoint and moves the station's trust score.
 */
export function useReportShare(station: Station | null) {
  const [shareOpen, setShareOpen] = useState(false);

  const openGoogleMaps = () => {
    if (!station || typeof window === "undefined") return;
    window.open(
      buildMapsUrl(station.lat, station.lng),
      "_blank",
      "noopener,noreferrer",
    );
  };

  const share = async () => {
    if (!station) return;
    const payload = getSharePayload(station);

    try {
      // Prefer native share.
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share(payload);
        return;
      }
      setShareOpen(true);
    } catch {
      setShareOpen(true);
    }
  };

  return {
    shareOpen,
    setShareOpen,
    openGoogleMaps,
    share,
  };
}
