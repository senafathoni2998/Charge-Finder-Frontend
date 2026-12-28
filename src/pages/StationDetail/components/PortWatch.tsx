import { useEffect, useState } from "react";
import { Alert, Button, Stack, Typography } from "@mui/material";
import NotificationsActiveIcon from "@mui/icons-material/NotificationsActive";
import { useTranslation } from "react-i18next";
import { fetchWatch, startWatch, stopWatch } from "../../../api/push";
import { UI } from "../../../theme/theme";
import { turnOnPush } from "../../../utils/push";
import { formatClock } from "../../../utils/time";

/** For a station that is full: says when a port is free, also when the app is closed. */
export default function PortWatch({ stationId }: { stationId: string }) {
  const { t } = useTranslation("stationDetail");
  // Null until the server says that it can do this.
  const [watch, setWatch] = useState<{ until: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetchWatch(stationId, controller.signal).then(({ available, until }) => {
      if (!controller.signal.aborted && available) setWatch({ until });
    });
    return () => controller.abort();
  }, [stationId]);

  const start = async (): Promise<string | null> => {
    const state = await turnOnPush();
    if (state !== "on") return t(`watch.${state}`);
    const result = await startWatch(stationId);
    if (!result.ok) return result.error ?? t("watch.failed");
    setWatch({ until: result.until });
    return null;
  };
  const stop = async (): Promise<string | null> => {
    const result = await stopWatch(stationId);
    if (!result.ok) return result.error ?? t("watch.failed");
    setWatch({ until: null });
    return null;
  };
  const run = async (action: () => Promise<string | null>) => {
    setBusy(true);
    setProblem(null);
    setProblem(await action());
    setBusy(false);
  };

  if (!watch) return null;
  return (
    <Stack spacing={1} sx={{ alignItems: "flex-start" }}>
      {watch.until ? (
        <>
          <Typography role="status" variant="body2" sx={{ color: UI.text2 }}>
            {t("watch.on", { time: formatClock(watch.until) })}
          </Typography>
          <Button size="small" disabled={busy} onClick={() => void run(stop)}>
            {t("watch.stop")}
          </Button>
        </>
      ) : (
        <Button
          size="small"
          disabled={busy}
          startIcon={<NotificationsActiveIcon />}
          onClick={() => void run(start)}
        >
          {t("watch.start")}
        </Button>
      )}
      {problem ? (
        <Alert severity="warning" sx={{ borderRadius: 3 }}>
          {problem}
        </Alert>
      ) : null}
    </Stack>
  );
}
