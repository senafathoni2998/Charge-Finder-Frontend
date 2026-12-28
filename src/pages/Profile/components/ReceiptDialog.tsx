import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import type { ChargingHistoryEntry } from "../../../api/chargingHistory";
import { InfoRow, Receipt } from "../../../components";
import { UI } from "../../../theme/theme";
import { receiptOf } from "../../../utils/receipt";
import { formatPeriod } from "../../../utils/time";

/** One session, with everything that is known about it. */
export default function ReceiptDialog({
  session,
  open,
  onClose,
}: {
  session: ChargingHistoryEntry;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation("profile");
  const receipt = receiptOf(session);
  const { startingBatteryPercent: from, batteryPercentage: to } = session;

  const rows = [
    ["time", formatPeriod(session.startedAt, session.endedAt)],
    ["car", session.vehicleName],
    [
      "connector",
      [
        session.connectorType,
        session.chargingSpeed
          ? t(`speeds.${session.chargingSpeed}`, { ns: "stationDetail" })
          : null,
      ]
        .filter(Boolean)
        .join(", "),
    ],
    [
      "battery",
      to == null
        ? null
        : from == null || from === to
          ? `${to}%`
          : t("receipt.batteryChange", { from, to }),
    ],
  ].filter((row): row is [string, string] => Boolean(row[1]));

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby="receipt-dialog-title"
    >
      <DialogTitle id="receipt-dialog-title">{t("receipt.title")}</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Box>
            <Typography sx={{ fontWeight: 900, color: UI.text }}>
              {session.stationName || t("history.session")}
            </Typography>
            {session.stationAddress ? (
              <Typography variant="body2" sx={{ color: UI.text2 }}>
                {session.stationAddress}
              </Typography>
            ) : null}
          </Box>
          <Stack component="dl" spacing={1} sx={{ m: 0 }}>
            {rows.map(([name, value]) => (
              <InfoRow key={name} label={t(`receipt.${name}`)} value={value} />
            ))}
          </Stack>
          {receipt ? <Receipt receipt={receipt} /> : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="contained" onClick={onClose}>
          {t("actions.close", { ns: "common" })}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
