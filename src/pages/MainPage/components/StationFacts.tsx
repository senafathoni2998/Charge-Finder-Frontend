import { Box, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { UI } from "../../../theme/theme";
import { stationPorts } from "../../../utils/distance";
import { isReal } from "../../../utils/stations";
import type { Station } from "../types";
import { stationPrice } from "../utils";
import StatusDot from "./StatusDot";

// The two things a driver compares stations by: is there a free port, and what does
// it cost. Nobody knows the first of a real station, so there it is who runs it: that says
// which app one needs. Renders bare items so the caller decides what else shares the row.
export default function StationFacts({
  station,
}: {
  station: Station;
}) {
  const { t } = useTranslation("mainPage");
  const { free, total } = stationPorts(station.connectors);
  const price = stationPrice(station.pricing);
  const color = free > 0 ? "#2e7d32" : UI.danger;

  return (
    <>
      {/* The counter keeps its last value when a station goes down, so an offline
          one would still promise free ports. */}
      {isReal(station) ? (
        station.operator ? (
          <Typography variant="body2" sx={{ fontWeight: 800, color: UI.text }}>
            {station.operator}
          </Typography>
        ) : null
      ) : total > 0 && station.status !== "OFFLINE" ? (
        <Box
          sx={{
            display: "inline-flex",
            alignItems: "center",
            gap: 0.75,
            px: 1,
            py: 0.25,
            borderRadius: 999,
            border: `1px solid ${
              free > 0 ? "rgba(46,125,50,0.3)" : "rgba(211,47,47,0.3)"
            }`,
            backgroundColor:
              free > 0 ? "rgba(46,125,50,0.08)" : "rgba(211,47,47,0.08)",
          }}
        >
          <StatusDot color={color} />
          <Typography variant="caption" sx={{ fontWeight: 800, color }}>
            {free > 0
              ? t("station.portsFree", { free, total })
              : t("station.full")}
          </Typography>
        </Box>
      ) : null}
      {price ? (
        <Typography variant="body2" sx={{ fontWeight: 800, color: UI.text }}>
          {price}
        </Typography>
      ) : null}
    </>
  );
}
