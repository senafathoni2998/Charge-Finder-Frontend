import { CircularProgress, Fade, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { UI } from "../theme/theme";

/** A whole screen that is on its way. Waits a moment, so that a fast one does not flicker. */
export default function PageLoading() {
  const { t } = useTranslation("nav");
  return (
    <Fade in appear style={{ transitionDelay: "300ms" }}>
      <Stack
        spacing={1}
        sx={{ alignItems: "center", justifyContent: "center", minHeight: "100dvh" }}
      >
        <CircularProgress size={32} />
        <Typography sx={{ fontWeight: 700, color: UI.text }}>
          {t("loading")}
        </Typography>
      </Stack>
    </Fade>
  );
}
