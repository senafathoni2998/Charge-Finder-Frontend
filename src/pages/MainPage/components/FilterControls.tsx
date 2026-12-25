import { useState } from "react";
import {
  Box,
  Button,
  Chip,
  FormControlLabel,
  MenuItem,
  Slider,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import { UI } from "../../../theme/theme";
import type { ConnectorType } from "../../../models/model";
import type { UserCar } from "../../../features/auth/authSlice";
import { CONNECTOR_OPTIONS, MAX_RADIUS_KM } from "../constants";
import type { FilterControlsProps } from "../types";
import { plugSummary } from "../utils";

function GuestModePrompt({ onLogin }: { onLogin: () => void }) {
  const { t } = useTranslation("mainPage");
  return (
    <Box
      sx={{
        p: 1.5,
        borderRadius: 3,
        border: `1px dashed ${UI.border}`,
        backgroundColor: "rgba(10,10,16,0.02)",
      }}
    >
      <Stack spacing={0.75}>
        <Typography sx={{ fontWeight: 900, color: UI.text }}>
          {t("guestMode.title")}
        </Typography>
        <Typography variant="body2" sx={{ color: UI.text2 }}>
          {t("guestMode.description")}
        </Typography>
        <Button
          size="small"
          variant="outlined"
          onClick={onLogin}
          sx={{
            textTransform: "none",
            borderRadius: 3,
            borderColor: UI.border,
            color: UI.text,
            alignSelf: "flex-start",
          }}
        >
          {t("guestMode.login")}
        </Button>
      </Stack>
    </Box>
  );
}

function CarSelector({
  activeCarId,
  cars,
  onSelectCar,
}: {
  activeCarId: string | null;
  cars: UserCar[];
  onSelectCar: (carId: string) => void;
}) {
  const { t } = useTranslation("mainPage");
  return (
    <TextField
      select
      size="small"
      label={t("car.selectedCar")}
      value={activeCarId ?? ""}
      onChange={(event) => onSelectCar(String(event.target.value))}
      fullWidth
      sx={{
        mt: 0.5,
        "& .MuiOutlinedInput-root": {
          borderRadius: 3,
          backgroundColor: "rgba(10,10,16,0.02)",
        },
      }}
    >
      {cars.map((car) => (
        <MenuItem key={car.id} value={car.id}>
          {car.name}
          {Number.isFinite(car.batteryCapacity)
            ? `, ${car.batteryCapacity} kWh`
            : ""}
        </MenuItem>
      ))}
    </TextField>
  );
}

function CarFilterToggle({
  enabled,
  needs,
  onToggle,
}: {
  enabled: boolean;
  /** What the car needs from a station. */
  needs: string;
  onToggle: (enabled: boolean) => void;
}) {
  const { t } = useTranslation("mainPage");
  return (
    <FormControlLabel
      labelPlacement="start"
      control={
        <Switch
          checked={enabled}
          onChange={(event) => onToggle(event.target.checked)}
        />
      }
      label={
        <>
          <Typography variant="body2" sx={{ color: UI.text, fontWeight: 700 }}>
            {t("car.useToFilter")}
          </Typography>
          {enabled ? (
            <Typography variant="body2" sx={{ color: UI.text2 }}>
              {needs}
            </Typography>
          ) : null}
        </>
      }
      sx={{ mx: 0, justifyContent: "space-between" }}
    />
  );
}

function AddCarPrompt({ onAddCar }: { onAddCar: () => void }) {
  const { t } = useTranslation("mainPage");
  return (
    <Stack spacing={1} sx={{ mt: 0.75 }}>
      <Typography variant="body2" sx={{ color: UI.text2 }}>
        {t("car.addPrompt")}
      </Typography>
      <Button
        size="small"
        variant="outlined"
        onClick={onAddCar}
        sx={{
          textTransform: "none",
          borderRadius: 3,
          borderColor: UI.border,
          color: UI.text,
          alignSelf: "flex-start",
        }}
      >
        {t("car.addCar")}
      </Button>
    </Stack>
  );
}

function ConnectorFilters({
  connectorSet,
  onToggleConnector,
}: {
  connectorSet: Set<ConnectorType>;
  onToggleConnector: (connector: ConnectorType) => void;
}) {
  const { t } = useTranslation("mainPage");
  return (
    <Box>
      <Typography variant="caption" sx={{ color: UI.text3 }}>
        {t("filters.connectors")}
      </Typography>
      <Stack direction="row" spacing={1} sx={{ mt: 1, flexWrap: "wrap" }}>
        {CONNECTOR_OPTIONS.map((connector) => {
          const active = connectorSet.has(connector);
          return (
            <Chip
              key={connector}
              clickable
              label={connector}
              variant="outlined"
              aria-pressed={active}
              onClick={() => onToggleConnector(connector)}
              sx={{
                borderRadius: 999,
                backgroundColor: active ? UI.brandTint : "transparent",
                borderColor: active ? UI.brand : UI.border2,
                color: UI.text,
                fontWeight: 700,
              }}
            />
          );
        })}
      </Stack>
    </Box>
  );
}

type FilterSliderProps = {
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onCommit: (value: number) => void;
};

// A slider that follows the thumb while dragging and reports once, on release.
// Reporting every step sent a search and rewrote the address for each one, and
// Safari refuses more than 100 address changes in 30 seconds.
function FilterSlider({
  label,
  unit,
  value,
  min,
  max,
  step,
  onCommit,
}: FilterSliderProps) {
  const [draft, setDraft] = useState<number | null>(null);
  // Drop the draft once the reported value has come back.
  const [seenValue, setSeenValue] = useState(value);
  if (seenValue !== value) {
    setSeenValue(value);
    setDraft(null);
  }
  const single = (next: number | number[]) =>
    Array.isArray(next) ? next[0] : next;

  return (
    <Box>
      <Stack
        direction="row"
        sx={{ justifyContent: "space-between", alignItems: "center" }}
      >
        <Typography variant="caption" sx={{ color: UI.text3 }}>
          {label}
        </Typography>
        <Typography variant="caption" sx={{ color: UI.text2, fontWeight: 700 }}>
          {draft ?? value} {unit}
        </Typography>
      </Stack>
      <Slider
        aria-label={label}
        value={draft ?? value}
        onChange={(_, next) => setDraft(single(next))}
        onChangeCommitted={(_, next) => onCommit(single(next))}
        step={step}
        min={min}
        max={max}
        sx={{ mt: 1 }}
      />
    </Box>
  );
}

/**
 * Everything that narrows the results besides the search text and availability:
 * distance, the driver's car, connector types and minimum power.
 *
 * Shown inside the sidebar on wide screens and in a sheet on a phone.
 */
export default function FilterControls({
  filterValues,
  filterActions,
  authState,
  carState,
}: FilterControlsProps) {
  const { t } = useTranslation("mainPage");
  const { connectorSet, minKW, radiusKm, useCarFilter } = filterValues;
  const { isAuthenticated, onLogin, onAddCar } = authState;
  const { activeCarId, activeCar, cars, onSelectCar } = carState;

  return (
    <Stack spacing={2}>
      <FilterSlider
        label={t("filters.distance")}
        unit="km"
        value={Number.isFinite(radiusKm) ? radiusKm : 0}
        min={1}
        max={MAX_RADIUS_KM}
        step={1}
        onCommit={filterActions.onRadiusKmChange}
      />

      {isAuthenticated ? (
        <Box>
          <Typography variant="caption" sx={{ color: UI.text3 }}>
            {t("filters.myCar")}
          </Typography>
          {activeCar ? (
            <Stack spacing={1} sx={{ mt: 0.75, pt: 0.75 }}>
              <CarSelector
                activeCarId={activeCarId}
                cars={cars}
                onSelectCar={onSelectCar}
              />
              <CarFilterToggle
                enabled={useCarFilter}
                needs={plugSummary(filterValues)}
                onToggle={filterActions.onToggleUseCarFilter}
              />
            </Stack>
          ) : (
            <AddCarPrompt onAddCar={onAddCar} />
          )}
        </Box>
      ) : (
        <GuestModePrompt onLogin={onLogin} />
      )}

      {/* The car decides both while it does the filtering. */}
      {useCarFilter ? null : (
        <>
          <ConnectorFilters
            connectorSet={connectorSet}
            onToggleConnector={filterActions.onToggleConnector}
          />
          <FilterSlider
            label={t("filters.minimumPower")}
            unit="kW"
            value={Number.isFinite(minKW) ? minKW : 0}
            min={0}
            max={200}
            step={10}
            onCommit={filterActions.onMinKWChange}
          />
        </>
      )}
    </Stack>
  );
}
