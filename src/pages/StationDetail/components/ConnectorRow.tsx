import { Box, Stack, Typography } from "@mui/material";
import CheckIcon from "@mui/icons-material/Check";
import { useTranslation } from "react-i18next";
import type { Connector } from "../../../models/model";
import { UI } from "../../../theme/theme";
import { stationPorts } from "../../../utils/distance";

// Availability accent colors.
const FREE_COLOR = "#2e7d32";
const FULL_COLOR = UI.danger;

type ConnectorRowProps = {
  c: Connector;
  /** One of the driver's cars can use this connector. */
  fits: boolean;
  /** The station is down, so its port numbers mean nothing. */
  offline: boolean;
};

export default function ConnectorRow({ c, fits, offline }: ConnectorRowProps) {
  const { t } = useTranslation("stationDetail");
  const { free, total } = stationPorts([c]);
  // Nobody tells us which ports of a real station are taken.
  const known = c.availablePorts != null;
  const accent = free > 0 ? FREE_COLOR : FULL_COLOR;

  return (
    <Box
      sx={{
        p: 1.5,
        borderRadius: 3,
        border: `1px solid ${UI.border2}`,
        backgroundColor: "rgba(10,10,16,0.02)",
      }}
    >
      <Stack spacing={1}>
        <Stack
          direction="row"
          spacing={1}
          sx={{ justifyContent: "space-between", alignItems: "baseline" }}
        >
          <Stack direction="row" spacing={1} sx={{ alignItems: "baseline" }}>
            <Typography sx={{ fontWeight: 900, color: UI.text }}>
              {c.type}
            </Typography>
            <Typography variant="body2" sx={{ color: UI.text2 }}>
              {c.powerKW} kW
            </Typography>
          </Stack>
          {offline || !total ? null : known ? (
            <Typography variant="body2" sx={{ color: accent, fontWeight: 800 }}>
              {free > 0
                ? t("connectors.free", { free, total })
                : t("connectors.full")}
            </Typography>
          ) : (
            <Typography variant="body2" sx={{ color: UI.text2, fontWeight: 700 }}>
              {t("connectors.ports", { count: total })}
            </Typography>
          )}
        </Stack>

        {offline || !total || !known ? null : (
          <Box
            aria-hidden
            sx={{
              height: 8,
              borderRadius: 999,
              backgroundColor: "rgba(10,10,16,0.06)",
              overflow: "hidden",
            }}
          >
            <Box
              sx={{
                width: `${(free / total) * 100}%`,
                height: "100%",
                borderRadius: 999,
                backgroundColor: accent,
                transition: "width 300ms ease, background-color 300ms ease",
              }}
            />
          </Box>
        )}

        {fits ? (
          <Stack
            direction="row"
            spacing={0.5}
            sx={{ alignItems: "center", color: UI.brand }}
          >
            <CheckIcon sx={{ fontSize: 16 }} />
            <Typography variant="caption" sx={{ fontWeight: 700 }}>
              {t("connectors.fits")}
            </Typography>
          </Stack>
        ) : null}
      </Stack>
    </Box>
  );
}
