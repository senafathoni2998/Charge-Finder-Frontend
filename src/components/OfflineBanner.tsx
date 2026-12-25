import { Alert, Snackbar } from "@mui/material";
import CloudOffIcon from "@mui/icons-material/CloudOff";
import { useTranslation } from "react-i18next";
import { formatTimeAgo } from "../utils/time";

type OfflineBannerProps = {
  /** Current browser connectivity (navigator.onLine). */
  isOnline: boolean;
  /** Whether the stations currently shown came from the last-known cache. */
  usingCachedData: boolean;
  /** When the shown cache snapshot was saved (epoch ms), if any. */
  savedAt?: number | null;
};

// Persistent, non-blocking banner shown while the user is offline and/or the map
// is showing last-known (cached) stations. Anchored below the app bar, and on a
// phone below the search bar too, so it never covers the controls.
export default function OfflineBanner({
  isOnline,
  usingCachedData,
  savedAt,
}: OfflineBannerProps) {
  const { t } = useTranslation("mainPage");

  const shouldShow = !isOnline || usingCachedData;
  if (!shouldShow) return null;

  const time = formatTimeAgo(savedAt);
  const severity = isOnline ? "info" : "warning";
  // Online with cached data means the last request failed.
  const message = !time
    ? t("offline.offline")
    : t(isOnline ? "offline.cached" : "offline.offlineCached", { time });

  return (
    <Snackbar
      open
      anchorOrigin={{ vertical: "top", horizontal: "center" }}
      sx={{ top: { xs: 172, md: 76 } }}
    >
      <Alert
        severity={severity}
        variant="filled"
        icon={<CloudOffIcon fontSize="inherit" />}
        sx={{ maxWidth: 520, boxShadow: 3 }}
      >
        {message}
      </Alert>
    </Snackbar>
  );
}
