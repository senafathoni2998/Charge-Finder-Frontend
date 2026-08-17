import { useEffect, useMemo, useState } from "react";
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
import type { UserCar } from "../../../features/auth/authSlice";
import {
  fetchReservationAvailability,
  type ReservationAvailability,
} from "../../../api/reservations";
import {
  DURATION_OPTIONS_MINUTES,
  buildReservationWindow,
  nextTimeSlot,
  toDateTimeLocalValue,
  type ReservationWindowError,
} from "../reservationWindow";

type ReserveDialogProps = {
  open: boolean;
  stationId: string;
  connectorTypes: ConnectorType[];
  vehicles: UserCar[];
  onClose: () => void;
  onConfirm: (args: {
    connectorType: ConnectorType;
    startTime: string;
    endTime: string;
    vehicleId: string | null;
  }) => void;
  isSubmitting?: boolean;
  submitError?: string | null;
};

/**
 * Books a slot at this station.
 *
 * Window rules are validated here as well as on the server — not to be the
 * authority, but so an out-of-range time is refused with a message that names the
 * problem, instead of a 422 attributed to no field.
 *
 * Remaining capacity is fetched for the chosen window so the user sees whether a
 * slot exists BEFORE submitting. It deliberately does not present that as a
 * guarantee: capacity counts reservations against the connector's total ports and
 * never consults `availablePorts`, so walk-up drivers can still occupy every port.
 */
export default function ReserveDialog(props: ReserveDialogProps) {
  const { t } = useTranslation("stationDetail");

  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby="reserve-dialog-title"
    >
      <DialogTitle id="reserve-dialog-title" sx={{ fontWeight: 900 }}>
        {t("reserveDialog.title")}
      </DialogTitle>
      {/* Remounted on every open rather than reset by an effect. The default
          start time is "the next half-hour from now", which is only correct at
          the moment the dialog opens — an effect would either recompute on
          unrelated renders or leave a stale value from a previous attempt that
          has since fallen into the past. */}
      {props.open ? <ReserveDialogBody {...props} /> : null}
    </Dialog>
  );
}

function ReserveDialogBody({
  stationId,
  connectorTypes,
  vehicles,
  onClose,
  onConfirm,
  isSubmitting = false,
  submitError = null,
}: ReserveDialogProps) {
  const { t } = useTranslation("stationDetail");

  const [connectorType, setConnectorType] = useState<ConnectorType | null>(
    connectorTypes[0] ?? null,
  );
  const [startLocal, setStartLocal] = useState(() =>
    toDateTimeLocalValue(nextTimeSlot(new Date())),
  );
  const [durationMinutes, setDurationMinutes] = useState<number>(60);
  const [vehicleId, setVehicleId] = useState<string>(vehicles[0]?.id ?? "");
  // Tagged with the window it describes. Nulling it from the effect when the
  // window turns invalid would be a synchronous setState (an extra render), and
  // worse, an untagged value can be shown for a window it was never fetched for.
  // Matching on the tag makes stale capacity structurally impossible to display.
  const [availability, setAvailability] = useState<{
    key: string;
    data: ReservationAvailability | null;
  } | null>(null);


  const window = useMemo(
    () => buildReservationWindow({ startLocal, durationMinutes }),
    [startLocal, durationMinutes],
  );

  const windowKey =
    connectorType && window.ok
      ? `${connectorType}|${window.startTime}|${window.endTime}`
      : null;

  useEffect(() => {
    if (!connectorType || !window.ok || !windowKey) {
      return;
    }

    const controller = new AbortController();
    let active = true;

    void fetchReservationAvailability({
      stationId,
      connectorType,
      startTime: window.startTime,
      endTime: window.endTime,
      signal: controller.signal,
    }).then((result) => {
      if (!active) return;
      // A failed capacity check must not block booking: the server re-checks on
      // create and is the authority. Showing nothing is honest; blocking would
      // turn a degraded read into an outage.
      setAvailability({
        key: windowKey,
        data: result.ok ? (result.availability ?? null) : null,
      });
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [stationId, connectorType, window, windowKey]);

  const windowErrorKey = (reason: ReservationWindowError) =>
    t(`reserveDialog.errors.${reason}`);

  // Derived, not stored: "we have a valid window but no answer for it yet" IS
  // the loading condition, so a separate flag would be a second source of truth
  // that has to be kept in step with this one.
  const availabilityLoading =
    Boolean(windowKey) && (!availability || availability.key !== windowKey);

  // Only the capacity fetched for the CURRENT window counts.
  const currentAvailability =
    availability && windowKey && availability.key === windowKey
      ? availability.data
      : null;
  const isFull = currentAvailability ? currentAvailability.available <= 0 : false;
  const canSubmit =
    !isSubmitting && Boolean(connectorType) && window.ok && !isFull;

  const handleConfirm = () => {
    if (!connectorType || !window.ok) return;
    onConfirm({
      connectorType,
      startTime: window.startTime,
      endTime: window.endTime,
      vehicleId: vehicleId || null,
    });
  };

  return (
    <>
      <DialogContent>
        <Stack spacing={2.5} sx={{ pt: 0.5 }}>
          {/* Stated up front, before any choices are made — this is what the user
              is actually agreeing to, and burying it under the button would be
              the product implying a slot it cannot hold. */}
          <Alert severity="info" sx={{ borderRadius: 2.5 }}>
            {t("reserveDialog.notGuaranteed")}
          </Alert>

          <Stack spacing={1}>
            <Typography variant="caption" sx={{ fontWeight: 800, color: UI.text2 }}>
              {t("reserveDialog.connector")}
            </Typography>
            <RadioGroup
              value={connectorType ?? ""}
              onChange={(event) =>
                setConnectorType(event.target.value as ConnectorType)
              }
            >
              {connectorTypes.map((type) => (
                <FormControlLabel
                  key={type}
                  value={type}
                  control={<Radio size="small" />}
                  label={type}
                />
              ))}
            </RadioGroup>
          </Stack>

          <TextField
            type="datetime-local"
            label={t("reserveDialog.startTime")}
            value={startLocal}
            onChange={(event) => setStartLocal(event.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
            error={!window.ok && window.reason !== "start-invalid"}
            helperText={!window.ok ? windowErrorKey(window.reason) : " "}
            fullWidth
          />

          <TextField
            select
            label={t("reserveDialog.duration")}
            value={durationMinutes}
            onChange={(event) => setDurationMinutes(Number(event.target.value))}
            fullWidth
          >
            {DURATION_OPTIONS_MINUTES.map((minutes) => (
              <MenuItem key={minutes} value={minutes}>
                {t("reserveDialog.durationOption", { minutes })}
              </MenuItem>
            ))}
          </TextField>

          {vehicles.length ? (
            <TextField
              select
              label={t("reserveDialog.vehicle")}
              value={vehicleId}
              onChange={(event) => setVehicleId(event.target.value)}
              fullWidth
            >
              {vehicles.map((vehicle) => (
                <MenuItem key={vehicle.id} value={vehicle.id}>
                  {vehicle.name}
                </MenuItem>
              ))}
            </TextField>
          ) : null}

          {availabilityLoading ? (
            <Typography variant="body2" sx={{ color: UI.text3 }}>
              {t("reserveDialog.checking")}
            </Typography>
          ) : currentAvailability ? (
            <Typography
              variant="body2"
              sx={{ color: isFull ? "#B3261E" : UI.text2 }}
            >
              {isFull
                ? t("reserveDialog.full")
                : t("reserveDialog.available", {
                    available: currentAvailability.available,
                    ports: currentAvailability.ports,
                  })}
            </Typography>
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
          {t("reserveDialog.cancel")}
        </Button>
        <Button
          variant="contained"
          onClick={handleConfirm}
          disabled={!canSubmit}
          sx={{ textTransform: "none", borderRadius: 2.5 }}
        >
          {isSubmitting ? t("reserveDialog.reserving") : t("reserveDialog.reserve")}
        </Button>
      </DialogActions>
    </>
  );
}
