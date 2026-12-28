import { Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { UI } from "../../../theme/theme";
import { formatDistance } from "../../../utils/distance";
import { isReal } from "../../../utils/stations";
import { formatTimeAgo } from "../../../utils/time";
import type { StationWithDistance } from "../types";

// How far the station is and how fresh its data is. Whatever is not known is left out.
export default function StationFootnote({
  station,
}: {
  station: StationWithDistance;
}) {
  const { t } = useTranslation("mainPage");
  const distance = formatDistance(station.distanceKm);
  // The page of a real station says when somebody last made sure of it.
  const updated = isReal(station) ? null : formatTimeAgo(station.lastUpdatedISO);
  if (!distance && !updated) return null;

  return (
    <Stack
      direction="row"
      spacing={1}
      sx={{ justifyContent: "space-between", alignItems: "center" }}
    >
      <Typography variant="body2" sx={{ color: UI.text2, fontWeight: 650 }}>
        {distance ? t("station.distanceAway", { distance }) : null}
      </Typography>
      <Typography variant="caption" sx={{ color: UI.text3 }}>
        {updated ? t("station.updatedAgo", { time: updated }) : null}
      </Typography>
    </Stack>
  );
}
