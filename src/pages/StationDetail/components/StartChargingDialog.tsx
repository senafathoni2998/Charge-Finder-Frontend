import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Slider,
  Stack,
  Switch,
  Typography,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import type { BusyProps } from "../../../components";
import type { UserCar } from "../../../features/auth/authSlice";
import type { Connector, ConnectorType } from "../../../models/model";
import { UI } from "../../../theme/theme";
import { carFits, isCarCharging } from "../../../utils/cars";
import { stationPorts } from "../../../utils/distance";
import { pickConnector, usableConnectors } from "../chargingOptions";
import { DEFAULT_NOTIFY_AT_PERCENT } from "../constants";
import type { Result } from "../hooks/useChargingSession";
import type { Ticket } from "../types";
import { formatKwh } from "../utils";
import ChoiceList from "./ChoiceList";

export type StartChoice = {
  connectorType: ConnectorType;
  vehicleId: string;
  /** Battery level to be told about, or null for only the end of the session. */
  notifyAtPercent: number | null;
};

type StartChargingDialogProps = {
  open: boolean;
  cars: UserCar[];
  carId: string | null;
  onCarChange: (carId: string) => void;
  connectors: Connector[];
  ticket: Ticket | null;
  onClose: () => void;
  onStart: (choice: StartChoice) => Promise<Result>;
};

const MAX_NOTIFY_AT = 95;
const NOTIFY_STEP = 5;

/** The last question before charging: which car, on which connector. */
export default function StartChargingDialog(props: StartChargingDialogProps) {
  const [busy, setBusy] = useState(false);
  const { t } = useTranslation("stationDetail");
  return (
    <Dialog
      open={props.open}
      // Closed too soon, nobody sees how it went.
      onClose={busy ? undefined : props.onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby="start-dialog-title"
    >
      <DialogTitle id="start-dialog-title">{t("startDialog.title")}</DialogTitle>
      {props.open ? (
        <StartChargingDialogBody {...props} busy={busy} onBusy={setBusy} />
      ) : null}
    </Dialog>
  );
}

function StartChargingDialogBody({
  cars,
  carId,
  onCarChange,
  connectors,
  ticket,
  onClose,
  onStart,
  busy,
  onBusy,
}: StartChargingDialogProps & BusyProps) {
  const { t } = useTranslation("stationDetail");
  const canCharge = (car: UserCar) =>
    carFits(car, connectors) && !isCarCharging(car);
  const available = cars.filter(canCharge);
  const car = available.find((item) => item.id === carId) ?? available[0] ?? null;

  const speed = ticket?.speed ?? "NORMAL";
  const carTypes = car?.connectorTypes ?? [];
  const usable = usableConnectors(connectors, carTypes, speed);
  const [chosenType, setChosenType] = useState<ConnectorType | null>(null);
  // A choice that has since become impossible, because the car changed or the last
  // port was taken, falls back to the suggestion.
  const connectorType = usable.some(
    (item) => item.type === chosenType && item.availablePorts > 0,
  )
    ? chosenType
    : usable.some((item) => item.availablePorts > 0)
      ? (pickConnector(connectors, carTypes, speed) ?? null)
      : null;

  // Only a level the battery has yet to reach is worth a reminder.
  const battery = car?.batteryPercent ?? 0;
  const minNotifyAt = Math.max(
    50,
    (Math.floor(battery / NOTIFY_STEP) + 1) * NOTIFY_STEP,
  );
  const canNotify = minNotifyAt <= MAX_NOTIFY_AT;
  const [notify, setNotify] = useState(true);
  const [chosenNotifyAt, setChosenNotifyAt] = useState(DEFAULT_NOTIFY_AT_PERCENT);
  const notifyAt = Math.max(minNotifyAt, chosenNotifyAt);

  const [problem, setProblem] = useState<string | null>(null);

  const handleStart = async () => {
    if (!car || !connectorType) return;
    onBusy(true);
    setProblem(null);
    const result = await onStart({
      connectorType,
      vehicleId: car.id,
      notifyAtPercent: notify && canNotify ? notifyAt : null,
    });
    onBusy(false);
    if (result.ok) onClose();
    else setProblem(result.error ?? t("page.couldNotStart"));
  };

  return (
    <>
      <DialogContent>
        <Stack spacing={2.5}>
          <Typography variant="body2" sx={{ color: UI.text2 }}>
            {ticket?.kwh
              ? `${t("startDialog.ticket", { kwh: formatKwh(ticket.kwh) })}. `
              : null}
            {t("startDialog.plugIn")}
          </Typography>

          <ChoiceList
            label={t("startDialog.car")}
            value={car?.id ?? null}
            onChange={onCarChange}
            choices={cars.map((item) => ({
              value: item.id,
              label: item.name,
              disabled: !canCharge(item),
              detail: isCarCharging(item)
                ? t("startDialog.carCharging")
                : !carFits(item, connectors)
                  ? t("startDialog.carNoFit")
                  : item.batteryPercent == null
                    ? undefined
                    : t("startDialog.battery", { percent: item.batteryPercent }),
            }))}
          />

          {!car ? null : usable.length ? (
            <ChoiceList
              label={t("startDialog.connector")}
              value={connectorType}
              onChange={setChosenType}
              choices={[...new Set(usable.map(({ type }) => type))].map((type) => {
                // The server is only told the type, and picks the port.
                const same = usable.filter((item) => item.type === type);
                const { free, total } = stationPorts(same);
                const powers = same.map((item) => item.powerKW);
                const power = [...new Set([Math.min(...powers), Math.max(...powers)])];
                return {
                  value: type,
                  label: type,
                  disabled: free === 0,
                  detail: t(
                    free > 0
                      ? "startDialog.connectorFree"
                      : "startDialog.connectorFull",
                    { power: power.join("–"), free, total },
                  ),
                };
              })}
            />
          ) : (
            <Alert severity="warning" sx={{ borderRadius: 3 }}>
              {t("startDialog.noConnector", { speed: t(`speeds.${speed}`) })}
            </Alert>
          )}

          {battery >= 100 ? (
            <Alert severity="warning" sx={{ borderRadius: 3 }}>
              {t("startDialog.full")}
            </Alert>
          ) : null}

          {canNotify ? (
            <Box>
              <Stack
                component="label"
                direction="row"
                spacing={1}
                sx={{ alignItems: "center", justifyContent: "space-between" }}
              >
                <Typography
                  variant="body2"
                  sx={{ fontWeight: 800, color: UI.text }}
                >
                  {notify
                    ? t("startDialog.notify", { percent: notifyAt })
                    : t("startDialog.notifyOff")}
                </Typography>
                <Switch
                  checked={notify}
                  onChange={(event) => setNotify(event.target.checked)}
                />
              </Stack>
              {notify && minNotifyAt < MAX_NOTIFY_AT ? (
                <Box sx={{ px: 1.25 }}>
                  <Slider
                    value={notifyAt}
                    min={minNotifyAt}
                    max={MAX_NOTIFY_AT}
                    step={NOTIFY_STEP}
                    marks
                    onChange={(_event, value) => setChosenNotifyAt(value as number)}
                    aria-label={t("startDialog.notify", { percent: notifyAt })}
                  />
                </Box>
              ) : null}
              <Typography variant="caption" sx={{ color: UI.text2 }}>
                {t("startDialog.notifyHint")}
              </Typography>
            </Box>
          ) : null}

          {problem ? (
            <Alert severity="error" sx={{ borderRadius: 3 }}>
              {problem}
            </Alert>
          ) : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={onClose} disabled={busy}>
          {t("actions.cancel", { ns: "common" })}
        </Button>
        <Button
          variant="contained"
          onClick={() => void handleStart()}
          disabled={!car || !connectorType || busy}
        >
          {busy ? t("startDialog.starting") : t("startDialog.start")}
        </Button>
      </DialogActions>
    </>
  );
}
