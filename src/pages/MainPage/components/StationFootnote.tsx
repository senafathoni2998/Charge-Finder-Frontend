import { Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { UI } from "../../../theme/theme";
import { formatDistance } from "../../../utils/distance";
import { formatTimeAgo } from "../../../utils/time";
import type { StationWithDistance } from "../types";

// How far the station is and how fresh its data is. Either half is left out when it
// is not known.
export default function StationFootnote({
  station,
}: {
  station: StationWithDistance;
}) {
  const { t } = useTranslation("mainPage");
  const distance = formatDistance(station.distanceKm);
  const updated = formatTimeAgo(station.lastUpdatedISO);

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
