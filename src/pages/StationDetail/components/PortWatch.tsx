import { useEffect, useState } from "react";
import { Alert, Button, Stack, Typography } from "@mui/material";
import NotificationsActiveIcon from "@mui/icons-material/NotificationsActive";
import { useTranslation } from "react-i18next";
import { fetchWatch, startWatch, stopWatch } from "../../../api/push";
import { UI } from "../../../theme/theme";
import { turnOnPush, type PushProgress } from "../../../utils/push";
import { formatClock } from "../../../utils/time";

/** For a station that is full: says when a port is free, also when the app is closed. */
export default function PortWatch({
  stationId,
  carId,
}: {
  stationId: string;
  /** The car that has to fit. */
  carId: string | null;
}) {
  const { t } = useTranslation("stationDetail");
  // Null until the server says that it can do this.
  const [watch, setWatch] = useState<{ until: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<PushProgress | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetchWatch(stationId, controller.signal).then(({ available, until }) => {
      if (!controller.signal.aborted && available) setWatch({ until });
    });
    return () => controller.abort();
  }, [stationId]);

  const until = watch?.until ?? null;
  useEffect(() => {
    if (!until) return;
    const isOver = () => setWatch({ until: null });
    const timer = setTimeout(isOver, Math.max(0, Date.parse(until) - Date.now()));
    return () => clearTimeout(timer);
  }, [until]);

  const start = async (): Promise<string | null> => {
    const state = await turnOnPush(setProgress);
    if (state !== "on") return t(`watch.${state}`);
    const result = await startWatch(stationId, carId);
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
    setProgress(null);
    setBusy(false);
  };

  if (!watch) return null;
  return (
    <Stack spacing={1} sx={{ alignItems: "flex-start" }}>
      {/* Always there, or a screen reader does not say what appears in it. */}
      <Typography role="status" variant="body2" sx={{ color: UI.text2 }}>
        {until
          ? t("watch.on", { time: formatClock(until) })
          : progress
            ? t(`push.${progress}`)
            : null}
      </Typography>
      {/* One button, so that the keyboard stays where it is. */}
      <Button
        size="small"
        aria-disabled={busy}
        startIcon={until ? undefined : <NotificationsActiveIcon />}
        onClick={() => {
          if (!busy) void run(until ? stop : start);
        }}
      >
        {t(until ? "watch.stop" : "watch.start")}
      </Button>
      {problem ? (
        <Alert severity="warning" sx={{ borderRadius: 3 }}>
          {problem}
        </Alert>
      ) : null}
    </Stack>
  );
}
