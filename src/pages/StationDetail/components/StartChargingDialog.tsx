import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Radio,
  RadioGroup,
  Slider,
  Stack,
  Switch,
  Typography,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import { UI } from "../../../theme/theme";
import type { ConnectorType } from "../../../models/model";
import type { UserCar } from "../../../features/auth/authSlice";
import { DEFAULT_NOTIFY_AT_PERCENT } from "../constants";

type StartChargingDialogProps = {
  open: boolean;
  connectorTypes: ConnectorType[];
  selectedConnectorType: ConnectorType | null;
  onConnectorChange: (value: ConnectorType) => void;
  vehicles: UserCar[];
  selectedVehicleId: string | null;
  onVehicleChange: (value: string) => void;
  /** Notify-me-at battery % threshold (1–99), or null when disabled. */
  notifyAtPercent: number | null;
  onNotifyAtPercentChange: (value: number | null) => void;
  onClose: () => void;
  onConfirm: () => void;
  isSubmitting?: boolean;
};

const isVehicleCharging = (vehicle: UserCar) =>
  typeof vehicle.chargingStatus === "string" &&
  vehicle.chargingStatus.trim().toUpperCase() === "CHARGING";

// Prompts the user to select a connector before starting a charge.
export default function StartChargingDialog({
  open,
  connectorTypes,
  selectedConnectorType,
  onConnectorChange,
  vehicles,
  selectedVehicleId,
  onVehicleChange,
  notifyAtPercent,
  onNotifyAtPercentChange,
  onClose,
  onConfirm,
  isSubmitting = false,
}: StartChargingDialogProps) {
  const { t } = useTranslation("stationDetail");
  const notifyEnabled = notifyAtPercent != null;
  const hasOptions = connectorTypes.length > 0;
  const hasVehicles = vehicles.length > 0;
  const hasAvailableVehicles =
    !hasVehicles || vehicles.some((vehicle) => !isVehicleCharging(vehicle));
  const selectedVehicle =
    vehicles.find((vehicle) => vehicle.id === selectedVehicleId) ?? null;
  const selectedVehicleCharging = selectedVehicle
    ? isVehicleCharging(selectedVehicle)
    : false;
  const canSubmit =
    hasOptions &&
    hasAvailableVehicles &&
    !!selectedConnectorType &&
    (!hasVehicles || (!!selectedVehicleId && !selectedVehicleCharging)) &&
    !isSubmitting;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="xs"
      slotProps={{
        paper: {
          sx: {
            borderRadius: 4,
            backgroundColor: UI.surface,
            border: `1px solid ${UI.border}`,
            color: UI.text,
            boxShadow: "0 24px 70px rgba(10,10,16,0.18)",
          },
        },
      }}
    >
      <DialogTitle sx={{ fontWeight: 950 }}>
        {t("startChargingDialog.title")}
      </DialogTitle>
      <DialogContent dividers sx={{ borderColor: UI.border2 }}>
        <Stack spacing={2}>
          {hasVehicles ? (
            <Box>
              <Typography
                variant="caption"
                sx={{ color: UI.text3, fontWeight: 700 }}
              >
                {t("startChargingDialog.vehicle")}
              </Typography>
              <RadioGroup
                value={selectedVehicleId ?? ""}
                onChange={(event) => onVehicleChange(event.target.value)}
              >
                <Stack spacing={0.75}>
                  {vehicles.map((vehicle) => {
                    const isCharging = isVehicleCharging(vehicle);
                    const baseLabel = Number.isFinite(vehicle.batteryCapacity)
                      ? `${vehicle.name} | ${vehicle.batteryCapacity} kWh`
                      : vehicle.name;
                    const label = isCharging
                      ? t("startChargingDialog.vehicleCharging", {
                          label: baseLabel,
                        })
                      : baseLabel;
                    return (
                      <FormControlLabel
                        key={vehicle.id}
                        value={vehicle.id}
                        control={<Radio />}
                        label={label}
                        disabled={isCharging}
                      />
                    );
                  })}
                </Stack>
              </RadioGroup>
              {!hasAvailableVehicles ? (
                <Typography variant="body2" sx={{ color: UI.text2 }}>
                  {t("startChargingDialog.allVehiclesCharging")}
                </Typography>
              ) : null}
            </Box>
          ) : null}

          {hasOptions ? (
            <Box>
              <Typography
                variant="caption"
                sx={{ color: UI.text3, fontWeight: 700 }}
              >
                {t("startChargingDialog.connector")}
              </Typography>
              <RadioGroup
                value={selectedConnectorType ?? ""}
                onChange={(event) =>
                  onConnectorChange(event.target.value as ConnectorType)
                }
              >
                <Stack spacing={0.75}>
                  {connectorTypes.map((type) => (
                    <FormControlLabel
                      key={type}
                      value={type}
                      control={<Radio />}
                      label={type}
                    />
                  ))}
                </Stack>
              </RadioGroup>
            </Box>
          ) : (
            <Typography variant="body2" sx={{ color: UI.text2 }}>
              {t("startChargingDialog.noConnectors")}
            </Typography>
          )}

          {/* Notify-me-at-% threshold (charge-complete is always notified). */}
          <Box>
            <Stack
              direction="row"
              sx={{ justifyContent: "space-between", alignItems: "center" }}
            >
              <Typography
                variant="caption"
                sx={{ color: UI.text3, fontWeight: 700 }}
              >
                {t("startChargingDialog.notifyAt")}
              </Typography>
              <Switch
                checked={notifyEnabled}
                onChange={(event) =>
                  onNotifyAtPercentChange(
                    event.target.checked ? DEFAULT_NOTIFY_AT_PERCENT : null
                  )
                }
                slotProps={{ input: { "aria-label": t("startChargingDialog.notifyAt") } }}
              />
            </Stack>
            {notifyEnabled ? (
              <Box sx={{ px: 1 }}>
                <Slider
                  value={notifyAtPercent ?? DEFAULT_NOTIFY_AT_PERCENT}
                  onChange={(_event, value) =>
                    onNotifyAtPercentChange(value as number)
                  }
                  min={50}
                  max={95}
                  step={5}
                  marks
                  valueLabelDisplay="auto"
                  aria-label={t("startChargingDialog.notifyAt")}
                />
                <Typography variant="body2" sx={{ color: UI.text2 }}>
                  {t("startChargingDialog.notifyAtHint", {
                    percent: notifyAtPercent ?? DEFAULT_NOTIFY_AT_PERCENT,
                  })}
                </Typography>
              </Box>
            ) : (
              <Typography variant="body2" sx={{ color: UI.text3 }}>
                {t("startChargingDialog.notifyAtOff")}
              </Typography>
            )}
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button
          variant="outlined"
          onClick={onClose}
          sx={{
            textTransform: "none",
            borderRadius: 3,
            borderColor: UI.border,
            color: UI.text,
          }}
        >
          {t("actions.cancel", { ns: "common" })}
        </Button>
        <Button
          variant="contained"
          onClick={onConfirm}
          disabled={!canSubmit}
          sx={{
            textTransform: "none",
            borderRadius: 3,
            background: UI.brandGradStrong,
            color: "white",
          }}
        >
          {t("startChargingDialog.startCharging")}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
