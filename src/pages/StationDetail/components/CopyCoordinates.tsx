import { IconButton, Stack, Typography } from "@mui/material";
import CheckIcon from "@mui/icons-material/Check";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import { useTranslation } from "react-i18next";
import { UI } from "../../../theme/theme";
import { useCopy } from "../hooks/useCopy";

/** The exact position, for use in another navigation app. */
export default function CopyCoordinates({
  lat,
  lng,
}: {
  lat: number;
  lng: number;
}) {
  const { t } = useTranslation("stationDetail");
  const text = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  const { copied, copy } = useCopy(text);

  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
      <Typography variant="body2" sx={{ color: UI.text2 }}>
        {t("overview.coordinates")}: {text}
      </Typography>
      <IconButton
        size="small"
        onClick={copy}
        aria-label={t("overview.copyCoordinates")}
        sx={{ color: UI.text2 }}
      >
        {copied ? (
          <CheckIcon fontSize="small" />
        ) : (
          <ContentCopyIcon fontSize="small" />
        )}
      </IconButton>
      <Typography role="status" variant="caption" sx={{ color: UI.text2 }}>
        {copied ? t("overview.copied") : null}
      </Typography>
    </Stack>
  );
}
