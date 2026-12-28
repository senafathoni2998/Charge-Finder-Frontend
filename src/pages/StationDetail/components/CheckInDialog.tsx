import { useState } from "react";
import {
  Alert,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useTranslation } from "react-i18next";

import type { CheckInOutcome } from "../../../api/checkIns";
import type { BusyProps } from "../../../components";
import type { ConnectorType } from "../../../models/model";
import { UI } from "../../../theme/theme";
import { formatDistance } from "../../../utils/distance";
import type { Result } from "../hooks/useChargingSession";
import ChoiceList from "./ChoiceList";

export type CheckInReport = {
  outcome: CheckInOutcome;
  connectorType: ConnectorType | null;
  note: string;
};

type CheckInDialogProps = {
  open: boolean;
  connectorTypes: ConnectorType[];
  /**
   * The reporter's REAL position, or null when location is unavailable.
   *
   * Deliberately not defaulted to a map centre. Proximity is the server's
   * eligibility rule, so substituting any fallback would let someone with
   * location denied file reports about stations they have never been near — and
   * those reports would move a score other drivers rely on.
   */
  userLocation: { lat: number; lng: number } | null;
  /** The position is being read right now. */
  locating: boolean;
  /** From `userLocation` to the station. */
  distanceKm: number | null;
  onRetryLocation: () => void;
  onClose: () => void;
  onSubmit: (report: CheckInReport) => Promise<Result>;
};

/**
 * "How was it?" — a driver's report of what they actually found.
 *
 * This replaces the old Report dialog, whose five options were all complaints
 * (broken connector, occupied, payment problem, station offline, other). A trust
 * score fed only by complaints is systematically biased: the most common real
 * interaction is "I plugged in and it worked", and if the product never offers a
 * way to say that, the only stations with data are the ones that failed someone.
 * WORKING is therefore the first option, not an afterthought.
 */
const OUTCOMES: CheckInOutcome[] = [
  "WORKING",
  "OCCUPIED",
  "BROKEN",
  "INACCESSIBLE",
];

/**
 * From here on it is worth asking whether they are at the right place. The server has
 * the last word (CHECK_IN_MAX_DISTANCE_KM), so this only warns.
 */
const FAR_AWAY_KM = 0.5;

export default function CheckInDialog(props: CheckInDialogProps) {
  const [busy, setBusy] = useState(false);
  const { t } = useTranslation("stationDetail");

  return (
    <Dialog
      open={props.open}
      // Closed too soon, nobody sees how it went.
      onClose={busy ? undefined : props.onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby="check-in-dialog-title"
    >
      <DialogTitle id="check-in-dialog-title">
        {t("checkInDialog.title")}
      </DialogTitle>
      {/* Remounted per open so a previous attempt's outcome and note never carry
          over into an unrelated report. */}
      {props.open ? (
        <CheckInDialogBody {...props} busy={busy} onBusy={setBusy} />
      ) : null}
    </Dialog>
  );
}

function CheckInDialogBody({
  connectorTypes,
  userLocation,
  locating,
  distanceKm,
  onRetryLocation,
  onClose,
  onSubmit,
  busy,
  onBusy,
}: CheckInDialogProps & BusyProps) {
  const { t } = useTranslation("stationDetail");

  const [outcome, setOutcome] = useState<CheckInOutcome>("WORKING");
  const [connectorType, setConnectorType] = useState<ConnectorType | "">("");
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  const handleSubmit = async () => {
    onBusy(true);
    setProblem(null);
    const result = await onSubmit({
      outcome,
      connectorType: connectorType || null,
      note,
    });
    onBusy(false);
    if (result.ok) onClose();
    else setProblem(result.error ?? t("checkInDialog.failed"));
  };

  const locationProblem = locating
    ? null
    : !userLocation
      ? t("checkInDialog.locationRequired")
      : distanceKm !== null && distanceKm > FAR_AWAY_KM
        ? t("checkInDialog.tooFar", { distance: formatDistance(distanceKm) })
        : null;

  return (
    <>
      <DialogContent>
        <Stack spacing={2.5}>
          <Typography variant="body2" sx={{ color: UI.text2 }}>
            {t("checkInDialog.intro")}
          </Typography>

          {/* First, so nobody fills in a report that cannot be sent. */}
          {locating ? (
            <Stack
              role="status"
              direction="row"
              spacing={1}
              sx={{ alignItems: "center", color: UI.text2 }}
            >
              <CircularProgress size={16} color="inherit" />
              <Typography variant="body2">
                {t("checkInDialog.locating")}
              </Typography>
            </Stack>
          ) : locationProblem ? (
            <Alert
              severity="warning"
              sx={{ borderRadius: 3 }}
              action={
                <Button color="inherit" size="small" onClick={onRetryLocation}>
                  {t("checkInDialog.retryLocation")}
                </Button>
              }
            >
              {locationProblem}
            </Alert>
          ) : null}

          <ChoiceList
            label={t("checkInDialog.question")}
            value={outcome}
            onChange={setOutcome}
            choices={OUTCOMES.map((value) => ({
              value,
              label: t(`checkInDialog.outcome.${value.toLowerCase()}`),
            }))}
          />

          {connectorTypes.length > 1 ? (
            <TextField
              select
              fullWidth
              label={t("checkInDialog.connector")}
              value={connectorType}
              onChange={(event) =>
                setConnectorType(event.target.value as ConnectorType | "")
              }
              slotProps={{
                select: { displayEmpty: true },
                inputLabel: { shrink: true },
              }}
            >
              <MenuItem value="">{t("checkInDialog.anyConnector")}</MenuItem>
              {connectorTypes.map((type) => (
                <MenuItem key={type} value={type}>
                  {type}
                </MenuItem>
              ))}
            </TextField>
          ) : null}

          <TextField
            label={t("checkInDialog.note")}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            multiline
            minRows={2}
            slotProps={{ htmlInput: { maxLength: 500 } }}
            fullWidth
          />

          {problem ? (
            <Alert severity="error" sx={{ borderRadius: 3 }}>
              {problem}
            </Alert>
          ) : null}
        </Stack>
      </DialogContent>

      <DialogActions>
        <Button variant="outlined" onClick={onClose} disabled={busy}>
          {t("checkInDialog.cancel")}
        </Button>
        <Button
          variant="contained"
          disabled={busy || locating || !userLocation}
          onClick={() => void handleSubmit()}
        >
          {busy ? t("checkInDialog.submitting") : t("checkInDialog.submit")}
        </Button>
      </DialogActions>
    </>
  );
}
