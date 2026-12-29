import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  Stack,
  Typography,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import { ConfirmDialog, Receipt } from "../../../components";
import { UI, VISUALLY_HIDDEN_SX } from "../../../theme/theme";
import { formatKwh } from "../../../utils/energy";
import type { PushProgress, PushState } from "../../../utils/push";
import type { ChargingSession } from "../chargingSession";
import type { Result } from "../hooks/useChargingSession";

type ChargingDialogProps = {
  open: boolean;
  session: ChargingSession;
  /** The numbers have stopped coming in. */
  stale: boolean;
  /** Notifications with the app closed, or how far that is. Null when nobody asked. */
  push: PushProgress | PushState | null;
  onClose: () => void;
  onStop: () => Promise<Result>;
  onReview: () => void;
};

/** How charging is going, and how it ended. */
export default function ChargingDialog({
  open,
  session,
  stale,
  push,
  onClose,
  onStop,
  onReview,
}: ChargingDialogProps) {
  const { t } = useTranslation("stationDetail");
  // The ticket that the question to stop is about, so that the question is gone when
  // that session is.
  const [stopping, setStopping] = useState<string | null>(null);

  const {
    batteryPercent,
    progress,
    remainingMinutes,
    kwh,
    deliveredKwh: delivered,
    receipt,
  } = session;
  const charging = session.status === "charging";
  const phase = charging ? "charging" : (session.outcome ?? "unknown");
  const known = phase !== "unknown";

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby="charging-dialog-title"
    >
      <DialogTitle id="charging-dialog-title">
        {t(`charging.title.${phase}`)}
      </DialogTitle>

      <DialogContent>
        <Stack spacing={2}>
          {charging && stale ? (
            <Alert severity="warning" sx={{ borderRadius: 3 }}>
              {t("charging.stale")}
            </Alert>
          ) : null}

          {known ? (
            <Box
              sx={{
                p: 2,
                borderRadius: 3,
                border: `1px solid ${UI.border2}`,
                backgroundColor: "rgba(124,92,255,0.05)",
              }}
            >
              <Stack spacing={1.25}>
                {batteryPercent === null ? null : (
                  <Typography
                    sx={{
                      fontSize: 28,
                      fontWeight: 950,
                      lineHeight: 1.1,
                      color: UI.text,
                    }}
                  >
                    {t("charging.battery", { percent: batteryPercent })}
                  </Typography>
                )}
                <LinearProgress
                  variant="determinate"
                  value={progress}
                  aria-label={t("charging.progress")}
                  sx={{
                    height: 10,
                    borderRadius: 999,
                    backgroundColor: "rgba(10,10,16,0.08)",
                    "& .MuiLinearProgress-bar": {
                      borderRadius: 999,
                      background: UI.brandGradStrong,
                    },
                  }}
                />
                {/* The receipt has its own line about how much was delivered. */}
                {receipt ? null : (
                  <Stack
                    direction="row"
                    spacing={1}
                    sx={{ justifyContent: "space-between", color: UI.text2 }}
                  >
                    <Typography variant="body2">
                      {delivered === null || kwh === null
                        ? null
                        : t("charging.delivered", {
                            delivered: formatKwh(delivered),
                            total: formatKwh(kwh),
                          })}
                    </Typography>
                    <Typography variant="body2">
                      {charging && remainingMinutes
                        ? t("charging.remaining", { count: remainingMinutes })
                        : null}
                    </Typography>
                  </Stack>
                )}
              </Stack>
            </Box>
          ) : null}

          {/* `polite`: the numbers move every few seconds and must not interrupt
              whatever else a screen reader is saying. */}
          <Box role="status" aria-live="polite" sx={VISUALLY_HIDDEN_SX}>
            {charging
              ? t("charging.announcement", { percent: progress })
              : t(`charging.title.${phase}`)}
          </Box>

          <Box sx={{ display: "grid", gap: 1, color: UI.text2 }}>
            <Typography variant="body2">
              {t(`charging.message.${phase}`)}
            </Typography>
            {/* Always there, or a screen reader does not say what appears in it. */}
            <Typography role="status" variant="body2">
              {charging && push ? t(`push.${push}`) : null}
            </Typography>
          </Box>

          {receipt ? <Receipt receipt={receipt} /> : null}
        </Stack>
      </DialogContent>

      <DialogActions>
        {charging ? (
          <Button
            variant="outlined"
            color="error"
            onClick={() => setStopping(session.ticket?.id ?? null)}
          >
            {t("charging.stop")}
          </Button>
        ) : phase === "completed" ? (
          <Button variant="outlined" onClick={onReview}>
            {t("charging.review")}
          </Button>
        ) : null}
        <Button variant="contained" onClick={onClose}>
          {t(charging ? "charging.hide" : "charging.done")}
        </Button>
      </DialogActions>

      <ConfirmDialog
        open={open && charging && stopping === session.ticket?.id}
        title={t("charging.stopConfirmTitle")}
        message={t("charging.stopConfirmMessage")}
        confirmLabel={t("charging.stopConfirm")}
        cancelLabel={t("charging.keepCharging")}
        onClose={() => setStopping(null)}
        onConfirm={async () => {
          const result = await onStop();
          return result.ok ? null : (result.error ?? t("page.couldNotStop"));
        }}
      />
    </Dialog>
  );
}
