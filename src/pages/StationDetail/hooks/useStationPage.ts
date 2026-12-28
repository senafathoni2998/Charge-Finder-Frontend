import { useCallback, useEffect } from "react";
import { useMediaQuery } from "@mui/material";
import { fetchStationReports } from "../../../api/checkIns";
import { useGeoLocation } from "../../../hooks/geolocation-hook";
import { useCars } from "../../../hooks/useCars";
import { useRequest } from "../../../hooks/useRequest";
import { haversineKm } from "../../../utils/distance";
import { useStationData } from "./useStationData";

export type StationPageData = ReturnType<typeof useStationPage>;

/** What the page of every station needs, real or not. */
export function useStationPage(stationId: string | undefined) {
  const isWide = useMediaQuery("(min-width:900px)", {
    noSsr: true,
    defaultMatches: true,
  });
  const data = useStationData(stationId);
  const garage = useCars();
  const reports = useRequest(
    useCallback(
      (signal?: AbortSignal) => fetchStationReports(stationId ?? "", signal),
      [stationId],
    ),
  );

  const geo = useGeoLocation();
  const { requestIfAllowed } = geo;
  useEffect(() => {
    void requestIfAllowed();
  }, [requestIfAllowed]);

  return {
    isWide,
    data,
    garage,
    reports,
    geo,
    // Only from where the person really is. A guess would be shown as a fact.
    distanceKm:
      geo.loc && data.station ? haversineKm(geo.loc, data.station) : null,
  };
}
