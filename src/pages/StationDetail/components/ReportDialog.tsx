import { createStationCheckIn } from "../../../api/checkIns";
import type { useGeoLocation } from "../../../hooks/geolocation-hook";
import type { Station } from "../types";
import CheckInDialog from "./CheckInDialog";

/** Asks what a driver found at this station, and sends it. */
export default function ReportDialog({
  open,
  station,
  geo,
  distanceKm,
  onClose,
  onSent,
}: {
  open: boolean;
  station: Station;
  geo: ReturnType<typeof useGeoLocation>;
  distanceKm: number | null;
  onClose: () => void;
  onSent: () => void;
}) {
  return (
    <CheckInDialog
      open={open}
      connectorTypes={[...new Set(station.connectors.map(({ type }) => type))]}
      userLocation={geo.loc}
      locating={geo.loading}
      distanceKm={distanceKm}
      onRetryLocation={geo.request}
      onClose={onClose}
      onSubmit={async (report) => {
        if (!geo.loc) return { ok: false };
        const result = await createStationCheckIn({
          stationId: station.id,
          ...report,
          ...geo.loc,
        });
        if (!result.ok) return { ok: false, error: result.error };
        onSent();
        return { ok: true };
      }}
    />
  );
}
