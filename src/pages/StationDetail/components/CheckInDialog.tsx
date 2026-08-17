import { useState } from "react";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Radio,
  RadioGroup,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useTranslation } from "react-i18next";

import { UI } from "../../../theme/theme";
import type { ConnectorType } from "../../../models/model";
import type { CheckInOutcome } from "../../../api/checkIns";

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
  onClose: () => void;
  onSubmit: (args: {
    outcome: CheckInOutcome;
    connectorType: ConnectorType | null;
    note: string;
  }) => void;
  isSubmitting?: boolean;
  submitError?: string | null;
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

export default function CheckInDialog(props: CheckInDialogProps) {
  const { t } = useTranslation("stationDetail");

  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby="check-in-dialog-title"
    >
      <DialogTitle id="check-in-dialog-title" sx={{ fontWeight: 900 }}>
        {t("checkInDialog.title")}
      </DialogTitle>
      {/* Remounted per open so a previous attempt's outcome and note never carry
          over into an unrelated report. */}
      {props.open ? <CheckInDialogBody {...props} /> : null}
    </Dialog>
  );
}

function CheckInDialogBody({
  connectorTypes,
  userLocation,
  onClose,
  onSubmit,
  isSubmitting = false,
  submitError = null,
}: CheckInDialogProps) {
  const { t } = useTranslation("stationDetail");

  const [outcome, setOutcome] = useState<CheckInOutcome>("WORKING");
  const [connectorType, setConnectorType] = useState<string>("");
  const [note, setNote] = useState("");

  const canSubmit = !isSubmitting && Boolean(userLocation);

  return (
    <>
      <DialogContent>
        <Stack spacing={2.5} sx={{ pt: 0.5 }}>
          <Typography variant="body2" sx={{ color: UI.text2 }}>
            {t("checkInDialog.intro")}
          </Typography>

          <RadioGroup
            value={outcome}
            onChange={(event) => setOutcome(event.target.value as CheckInOutcome)}
          >
            {OUTCOMES.map((value) => (
              <FormControlLabel
                key={value}
                value={value}
                control={<Radio size="small" />}
                label={t(`checkInDialog.outcome.${value.toLowerCase()}`)}
              />
            ))}
          </RadioGroup>

          {connectorTypes.length ? (
            <TextField
              select
              label={t("checkInDialog.connector")}
              value={connectorType}
              onChange={(event) => setConnectorType(event.target.value)}
              fullWidth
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

          {/* Blocking, not a warning: without a real position the server rejects
              the report anyway, and letting the user write one first would waste
              their effort. */}
          {!userLocation ? (
            <Alert severity="warning" sx={{ borderRadius: 2.5 }}>
              {t("checkInDialog.locationRequired")}
            </Alert>
          ) : null}

          {submitError ? (
            <Alert severity="error" sx={{ borderRadius: 2.5 }}>
              {submitError}
            </Alert>
          ) : null}
        </Stack>
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} sx={{ textTransform: "none" }}>
          {t("checkInDialog.cancel")}
        </Button>
        <Button
          variant="contained"
          disabled={!canSubmit}
          onClick={() =>
            onSubmit({
              outcome,
              connectorType: (connectorType as ConnectorType) || null,
              note,
            })
          }
          sx={{ textTransform: "none", borderRadius: 2.5 }}
        >
          {isSubmitting
            ? t("checkInDialog.submitting")
            : t("checkInDialog.submit")}
        </Button>
      </DialogActions>
    </>
  );
}
