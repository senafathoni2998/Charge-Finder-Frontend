import { Box, ButtonBase, Typography } from "@mui/material";
import BatteryAlertIcon from "@mui/icons-material/BatteryAlert";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import { useTranslation } from "react-i18next";
import { UI } from "../../../theme/theme";

// Dark enough to read on its own light background.
const AMBER = { icon: "#8A6108", tint: "rgba(255,193,7,0.16)" };

/** The way to LowBatteryDialog, above the list of stations. */
export default function LowBatteryEntry({
  percent,
  onOpen,
}: {
  /** What is left in the battery, when that is little. */
  percent: number | null;
  onOpen: () => void;
}) {
  const { t } = useTranslation("mainPage");
  const low = percent !== null;
  return (
    <ButtonBase
      onClick={onOpen}
      sx={{
        width: "100%",
        gap: 1.25,
        px: 1.5,
        py: 1,
        borderRadius: 3,
        border: `1px solid ${UI.border2}`,
        backgroundColor: low ? AMBER.tint : UI.surface,
        color: UI.text,
        font: "inherit",
        textAlign: "left",
      }}
    >
      <BatteryAlertIcon
        fontSize="small"
        sx={{ color: low ? AMBER.icon : UI.text2 }}
      />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" sx={{ fontWeight: 800 }}>
          {low ? t("lowBattery.entryLow", { percent }) : t("lowBattery.entry")}
        </Typography>
        <Typography variant="body2" sx={{ color: UI.text2 }}>
          {t("lowBattery.entryHint")}
        </Typography>
      </Box>
      <ChevronRightIcon fontSize="small" sx={{ color: UI.text3 }} />
    </ButtonBase>
  );
}
