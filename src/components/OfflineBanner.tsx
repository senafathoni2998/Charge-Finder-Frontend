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
  /** Over the page, below the app bar. Otherwise it stays where it is put. */
  floating?: boolean;
};

// Persistent, non-blocking banner shown while the user is offline and/or the map
// is showing last-known (cached) stations.
export default function OfflineBanner({
  isOnline,
  usingCachedData,
  savedAt,
  floating = true,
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

  const alert = (
    <Alert
      severity={severity}
      variant="filled"
      icon={<CloudOffIcon fontSize="inherit" />}
      sx={{ maxWidth: 520, boxShadow: 3 }}
    >
      {message}
    </Alert>
  );
  return floating ? (
    <Snackbar
      open
      anchorOrigin={{ vertical: "top", horizontal: "center" }}
      sx={{ top: { xs: 76 } }}
    >
      {alert}
    </Snackbar>
  ) : (
    alert
  );
}
