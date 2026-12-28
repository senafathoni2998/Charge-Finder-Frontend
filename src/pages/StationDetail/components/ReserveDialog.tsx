import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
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

import {
  fetchReservationAvailability,
  type ReservationAvailability,
} from "../../../api/reservations";
import type { BusyProps } from "../../../components";
import type { UserCar } from "../../../features/auth/authSlice";
import type { ConnectorType } from "../../../models/model";
import { UI } from "../../../theme/theme";
import { carFits } from "../../../utils/cars";
import type { Result } from "../hooks/useChargingSession";
import {
  DURATION_OPTIONS_MINUTES,
  RESERVATION_LIMITS,
  buildReservationWindow,
  nextTimeSlot,
  toDateTimeLocalValue,
} from "../reservationWindow";
import type { Station } from "../types";
import ChoiceList from "./ChoiceList";

export type ReservationRequest = {
  connectorType: ConnectorType;
  startTime: string;
  endTime: string;
  vehicleId: string | null;
};

type ReserveDialogProps = {
  open: boolean;
  station: Station;
  cars: UserCar[];
  /** The car to start from. */
  carId: string | null;
  onClose: () => void;
  onConfirm: (request: ReservationRequest) => Promise<Result>;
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
  const [busy, setBusy] = useState(false);
  const { t } = useTranslation("stationDetail");

  return (
    <Dialog
      open={props.open}
      // Closed too soon, nobody sees how it went.
      onClose={busy ? undefined : props.onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby="reserve-dialog-title"
    >
      <DialogTitle id="reserve-dialog-title">
        {t("reserveDialog.title")}
      </DialogTitle>
      {/* Remounted on every open rather than reset by an effect. The default
          start time is "the next half-hour from now", which is only correct at
          the moment the dialog opens — an effect would either recompute on
          unrelated renders or leave a stale value from a previous attempt that
          has since fallen into the past. */}
      {props.open ? (
        <ReserveDialogBody {...props} busy={busy} onBusy={setBusy} />
      ) : null}
    </Dialog>
  );
}

function ReserveDialogBody({
  station,
  cars,
  carId,
  onClose,
  onConfirm,
  busy,
  onBusy,
}: ReserveDialogProps & BusyProps) {
  const { t } = useTranslation("stationDetail");

  // Only what can be used here: a slot on a connector that does not fit the car is
  // of no use to anyone.
  const fittingCars = cars.filter((car) => carFits(car, station.connectors));
  const [chosenCarId, setChosenCarId] = useState(carId);
  const car =
    fittingCars.find((item) => item.id === chosenCarId) ?? fittingCars[0] ?? null;

  const connectorTypes = [
    ...new Set(station.connectors.map((connector) => connector.type)),
  ].filter(
    (type) => !car?.connectorTypes.length || car.connectorTypes.includes(type),
  );
  const [chosenType, setChosenType] = useState<ConnectorType | null>(null);
  const connectorType =
    chosenType && connectorTypes.includes(chosenType)
      ? chosenType
      : (connectorTypes[0] ?? null);

  const [startLocal, setStartLocal] = useState(() =>
    toDateTimeLocalValue(nextTimeSlot(new Date())),
  );
  const [durationMinutes, setDurationMinutes] = useState<number>(60);
  // What the phone's own date picker lets people choose from.
  const [bookable] = useState(() => ({
    min: toDateTimeLocalValue(new Date()),
    max: toDateTimeLocalValue(
      new Date(Date.now() + RESERVATION_LIMITS.MAX_LEAD_MS),
    ),
  }));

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
      stationId: station.id,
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
  }, [station.id, connectorType, window, windowKey]);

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

  const [problem, setProblem] = useState<string | null>(null);

  const handleConfirm = async () => {
    if (!connectorType || !window.ok) return;
    onBusy(true);
    setProblem(null);
    const result = await onConfirm({
      connectorType,
      startTime: window.startTime,
      endTime: window.endTime,
      vehicleId: car?.id ?? null,
    });
    onBusy(false);
    if (result.ok) onClose();
    else setProblem(result.error ?? t("reserveDialog.failed"));
  };

  return (
    <>
      <DialogContent>
        <Stack spacing={2.5}>
          {/* Stated up front, before any choices are made — this is what the user
              is actually agreeing to, and burying it under the button would be
              the product implying a slot it cannot hold. */}
          <Alert severity="info" sx={{ borderRadius: 3 }}>
            {t("reserveDialog.notGuaranteed")}
          </Alert>

          {fittingCars.length > 1 && car ? (
            <TextField
              select
              fullWidth
              label={t("reserveDialog.vehicle")}
              value={car.id}
              onChange={(event) => setChosenCarId(event.target.value)}
            >
              {fittingCars.map((item) => (
                <MenuItem key={item.id} value={item.id}>
                  {item.name}
                </MenuItem>
              ))}
            </TextField>
          ) : null}

          <ChoiceList
            label={t("reserveDialog.connector")}
            value={connectorType}
            onChange={setChosenType}
            choices={connectorTypes.map((type) => ({ value: type, label: type }))}
          />

          <TextField
            type="datetime-local"
            label={t("reserveDialog.startTime")}
            value={startLocal}
            onChange={(event) => setStartLocal(event.target.value)}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: bookable }}
            error={!window.ok}
            helperText={
              window.ok ? null : t(`reserveDialog.errors.${window.reason}`)
            }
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
                {minutes < 60
                  ? t("reserveDialog.minutes", { count: minutes })
                  : t("reserveDialog.hours", { count: minutes / 60 })}
              </MenuItem>
            ))}
          </TextField>

          <Typography
            role="status"
            variant="body2"
            sx={{ color: isFull ? "error.main" : UI.text2, minHeight: 20 }}
          >
            {availabilityLoading
              ? t("reserveDialog.checking")
              : !currentAvailability
                ? null
                : isFull
                  ? t("reserveDialog.full")
                  : t("reserveDialog.available", {
                      available: currentAvailability.available,
                      ports: currentAvailability.ports,
                    })}
          </Typography>

          {problem ? (
            <Alert severity="error" sx={{ borderRadius: 3 }}>
              {problem}
            </Alert>
          ) : null}
        </Stack>
      </DialogContent>

      <DialogActions>
        <Button variant="outlined" onClick={onClose} disabled={busy}>
          {t("reserveDialog.cancel")}
        </Button>
        <Button
          variant="contained"
          onClick={() => void handleConfirm()}
          disabled={busy || !connectorType || !window.ok || isFull}
        >
          {busy ? t("reserveDialog.reserving") : t("reserveDialog.reserve")}
        </Button>
      </DialogActions>
    </>
  );
}
