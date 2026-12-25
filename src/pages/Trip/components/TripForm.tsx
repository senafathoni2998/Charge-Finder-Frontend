import { useState } from "react";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  MenuItem,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  type TextFieldProps,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import MapOutlinedIcon from "@mui/icons-material/MapOutlined";
import MyLocationIcon from "@mui/icons-material/MyLocation";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import type { TripPoint } from "../../../api/trips";
import { PlaceField, SectionCard } from "../../../components";
import type { UserCar } from "../../../features/auth/authSlice";
import { DETOUR } from "../../../hooks/useDetour";
import type { ConnectorType } from "../../../models/model";
import { UI } from "../../../theme/theme";
import { bringIntoView } from "../../../utils/scroll";
import {
  CONNECTOR_TYPES,
  knowsRange,
  type FilledForm,
  type NumberField,
  type TripErrors,
  type TripFormState,
} from "../tripForm";

export type TripEnd = "origin" | "destination";

type TripFormProps = {
  form: FilledForm;
  errors: TripErrors;
  onChange: (patch: Partial<TripFormState>) => void;
  onPlaceChange: (end: TripEnd, point: TripPoint | null) => void;
  cars: UserCar[];
  /** The car the trip is planned for, if any. */
  car: UserCar | null;
  /** The end the person wants to tap on the map. */
  placing: TripEnd | null;
  onPickOnMap: (end: TripEnd) => void;
  onUseMyLocation: () => void;
  locating: boolean;
  /** Why the location of the person is not known. */
  locationProblem: string | null;
  onPlan: () => void;
  planning: boolean;
  /** Why the trip could not be planned. */
  problem: string | null;
};

const OPTIONS: [NumberField, string][] = [
  ["bufferPercent", "form.reserve"],
  ["chargeToPercent", "form.chargeTo"],
  ["minPowerKW", "form.minPower"],
  ["maxDetourKm", "form.maxDetour"],
  ["efficiencyKwhPer100Km", "form.consumption"],
];

// A select cannot show the label of an empty value.
const NO_CAR = "none";

export default function TripForm({
  form,
  errors,
  onChange,
  onPlaceChange,
  cars,
  car,
  placing,
  onPickOnMap,
  onUseMyLocation,
  locating,
  locationProblem,
  onPlan,
  planning,
  problem,
}: TripFormProps) {
  const { t } = useTranslation("trip");
  const [optionsOpen, setOptionsOpen] = useState(false);
  const rangeKnown = knowsRange(car);
  const optionNeedsALook =
    OPTIONS.some(([field]) => errors[field]) ||
    (rangeKnown && Boolean(errors.rangeKm));

  const place = (end: TripEnd) => ({
    label: t(`form.${end}`),
    value: form[end],
    onChange: (point: TripPoint | null) => onPlaceChange(end, point),
    error: errors[end],
  });

  const onMap = (end: TripEnd) => (
    <Button
      size="small"
      startIcon={<MapOutlinedIcon />}
      aria-pressed={placing === end}
      onClick={() => onPickOnMap(end)}
      sx={{
        minHeight: 36,
        ...(placing === end && { backgroundColor: UI.brandTint }),
      }}
    >
      {t("form.onMap")}
    </Button>
  );

  const number = (field: NumberField, label: string, more?: TextFieldProps) => (
    <TextField
      key={field}
      label={label}
      type="number"
      value={form[field]}
      onChange={(event) => onChange({ [field]: event.target.value })}
      fullWidth
      slotProps={{ htmlInput: { inputMode: "decimal", step: "any" } }}
      {...more}
      error={Boolean(errors[field])}
      helperText={errors[field] ?? more?.helperText}
    />
  );

  return (
    <SectionCard
      heading="h1"
      title={t("form.title")}
      subtitle={t("form.subtitle")}
    >
      <Stack
        component="form"
        noValidate
        spacing={2}
        sx={{ pt: 0.5 }}
        onSubmit={(event) => {
          event.preventDefault();
          onPlan();
        }}
      >
        <PlaceField {...place("origin")}>
          <Button
            size="small"
            startIcon={<MyLocationIcon />}
            disabled={locating}
            onClick={onUseMyLocation}
            sx={{ minHeight: 36 }}
          >
            {locating ? t("form.locating") : t("form.myLocation")}
          </Button>
          {onMap("origin")}
        </PlaceField>
        {locationProblem ? (
          <Typography role="alert" variant="body2" color="error">
            {locationProblem}
          </Typography>
        ) : null}
        <PlaceField {...place("destination")}>{onMap("destination")}</PlaceField>

        {cars.length ? (
          <TextField
            select
            label={t("form.car")}
            value={car?.id ?? NO_CAR}
            onChange={(event) =>
              // Everything below follows the car again.
              onChange({
                vehicleId: event.target.value === NO_CAR ? "" : event.target.value,
                rangeKm: "",
                startBatteryPercent: null,
                minPowerKW: null,
                connectorTypes: null,
              })
            }
            fullWidth
          >
            {cars.map((option) => (
              <MenuItem key={option.id} value={option.id}>
                {option.name}
              </MenuItem>
            ))}
            <MenuItem value={NO_CAR}>{t("form.noCar")}</MenuItem>
          </TextField>
        ) : (
          <Button
            component={Link}
            to="/profile/cars/new?next=%2Ftrip"
            state={DETOUR}
            variant="outlined"
            startIcon={<AddIcon />}
          >
            {t("form.addCar")}
          </Button>
        )}

        {rangeKnown ? null : number("rangeKm", t("form.range"), { required: true })}
        {number("startBatteryPercent", t("form.battery"))}

        <Accordion
          disableGutters
          // Or MUI rounds only the corners it thinks are the outer ones.
          square
          elevation={0}
          expanded={optionsOpen || optionNeedsALook}
          onChange={(_event, open) => setOptionsOpen(open)}
          sx={{
            border: `1px solid ${UI.border2}`,
            borderRadius: 3,
            "&:before": { display: "none" },
            backgroundColor: "transparent",
          }}
        >
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Typography sx={{ fontWeight: 700, color: UI.text }}>
              {t("form.options")}
            </Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Box
              sx={{
                display: "grid",
                gap: 1.75,
                gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
              }}
            >
              {OPTIONS.map(([field, label]) => number(field, t(label)))}
              {rangeKnown
                ? number("rangeKm", t("form.range"), {
                    helperText: t("form.rangeHelper"),
                  })
                : null}
            </Box>
            <Typography
              id="trip-connectors"
              variant="body2"
              sx={{ color: UI.text2, mt: 1.5, mb: 0.75 }}
            >
              {t(
                form.connectorTypes.length
                  ? "form.connectors"
                  : "form.anyConnector",
              )}
            </Typography>
            <ToggleButtonGroup
              size="small"
              value={form.connectorTypes}
              onChange={(_event, types: ConnectorType[]) =>
                onChange({ connectorTypes: types })
              }
              aria-labelledby="trip-connectors"
            >
              {CONNECTOR_TYPES.map((type) => (
                <ToggleButton key={type} value={type}>
                  {type}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          </AccordionDetails>
        </Accordion>

        {problem ? (
          <Alert ref={bringIntoView} severity="error" sx={{ borderRadius: 3 }}>
            {problem}
          </Alert>
        ) : null}

        <Button type="submit" variant="contained" size="large" disabled={planning}>
          {planning ? t("form.planning") : t("form.plan")}
        </Button>
      </Stack>
    </SectionCard>
  );
}
