import { useEffect, useRef, useState } from "react";
import { Box, Stack } from "@mui/material";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";
import { reverseGeocode } from "../../api/geocode";
import type { SavedTrip, TripPoint } from "../../api/trips";
import { SectionCard } from "../../components";
import { useGeoLocation } from "../../hooks/geolocation-hook";
import { useCars } from "../../hooks/useCars";
import { UI } from "../../theme/theme";
import { bringIntoView } from "../../utils/scroll";
import SavedTripsList from "./components/SavedTripsList";
import TripForm, { type TripEnd } from "./components/TripForm";
import TripMap from "./components/TripMap";
import TripPlanResult from "./components/TripPlanResult";
import { useTripPlanner } from "./hooks/useTripPlanner";
import { forgetLastTrip, keepLastTrip, readLastTrip } from "./lastTrip";
import {
  EMPTY_FORM,
  fillIn,
  formOfTrip,
  readForm,
  type TripFormState,
} from "./tripForm";

// Stops below the app bar when scrolled to.
const SCROLL_TARGET = { scrollMarginTop: 80 };

export default function TripPlannerPage() {
  const { t } = useTranslation("trip");
  const { cars, activeCar } = useCars();
  const geo = useGeoLocation();
  const [last] = useState(readLastTrip);
  const planner = useTripPlanner(last);
  const { plan, planned } = planner;

  const [form, setForm] = useState(last?.form ?? EMPTY_FORM);
  // Mistakes are pointed out once the person has tried to plan the trip.
  const [tried, setTried] = useState(false);
  const [placing, setPlacing] = useState<TripEnd | null>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const tripRef = useRef<HTMLDivElement>(null);

  const car =
    form.vehicleId === null
      ? activeCar
      : (cars.find((option) => option.id === form.vehicleId) ?? null);
  const filled = fillIn(form, car);
  const read = readForm(filled, car);
  const errors = tried && "errors" in read ? read.errors : {};
  // Without being asked, the map takes whichever end is still missing.
  const nextEnd: TripEnd | null =
    placing ??
    (form.origin ? (form.destination ? null : "destination") : "origin");

  useEffect(() => {
    if (plan) bringIntoView(tripRef.current);
  }, [plan]);

  useEffect(() => {
    // Nothing changed yet. Keeping it again would start its day over at every visit.
    if (planned && planned === last && form === last.form) return;
    if (planned?.plan.feasible) keepLastTrip({ form, ...planned });
    else forgetLastTrip();
  }, [form, last, planned]);

  const change = (patch: Partial<TripFormState>) => {
    setForm((current) => ({ ...current, ...patch }));
    planner.clear();
  };

  const setEnd = async (end: TripEnd, point: TripPoint | null) => {
    if (end === "origin") geo.cancel();
    change({ [end]: point });
    if (!point || point.label) return;
    const { address } = await reverseGeocode(point.lat, point.lng);
    if (!address) return;
    setForm((current) =>
      // Unless it was moved in the meantime.
      current[end] === point
        ? { ...current, [end]: { ...point, label: address } }
        : current,
    );
  };

  const handlePickOnMap = (end: TripEnd) => {
    if (placing === end) return setPlacing(null);
    setPlacing(end);
    bringIntoView(tripRef.current);
  };

  const handlePick = (lat: number, lng: number) => {
    if (!nextEnd) return;
    void setEnd(nextEnd, { lat, lng });
    setPlacing(null);
    // Back to where they came from.
    if (placing) bringIntoView(formRef.current);
  };

  const handleUseMyLocation = async () => {
    const found = await geo.request();
    if (found) void setEnd("origin", found);
  };

  /** Marks what is missing, and goes there: on a phone it can be off the screen. */
  const showMistakes = () => {
    flushSync(() => setTried(true));
    formRef.current
      ?.querySelector<HTMLInputElement>("[aria-invalid=true]")
      ?.focus();
  };

  const handlePlan = () => {
    if ("errors" in read) return showMistakes();
    setTried(false);
    void planner.runPlan(read.input);
  };

  const handleOpen = (trip: SavedTrip) => {
    const next = formOfTrip(trip, cars);
    const itsCar = cars.find((option) => option.id === next.vehicleId) ?? null;
    const saved = readForm(fillIn(next, itsCar), itsCar);
    geo.cancel();
    setForm(next);
    setPlacing(null);
    planner.clear();
    if ("errors" in saved) return showMistakes();
    setTried(false);
    void planner.runPlan(saved.input);
  };

  return (
    <Box
      sx={{
        backgroundColor: UI.bg,
        px: { xs: 2, md: 3 },
        py: { xs: 2, md: 3 },
      }}
    >
      {/* One column on a phone: what to plan, the trip, then the saved ones. On a
          wide screen the trip sits beside the rest. */}
      <Box
        sx={{
          maxWidth: { xs: 720, md: 1200 },
          mx: "auto",
          display: "grid",
          gap: 2,
          alignItems: "start",
          gridTemplateColumns: {
            xs: "minmax(0, 1fr)",
            md: "minmax(0, 1fr) minmax(0, 1.4fr)",
          },
          gridTemplateRows: { md: "auto 1fr" },
        }}
      >
        <Box ref={formRef} sx={SCROLL_TARGET}>
          <TripForm
            form={filled}
            errors={errors}
            onChange={change}
            onPlaceChange={(end, point) => void setEnd(end, point)}
            cars={cars}
            car={car}
            placing={placing}
            onPickOnMap={handlePickOnMap}
            onUseMyLocation={() => void handleUseMyLocation()}
            locating={geo.loading}
            locationProblem={geo.error}
            onPlan={handlePlan}
            planning={planner.planning}
            problem={planner.planError}
          />
        </Box>
        <Stack
          ref={tripRef}
          spacing={2}
          sx={{
            ...SCROLL_TARGET,
            gridColumn: { md: 2 },
            gridRow: { md: "1 / span 2" },
          }}
        >
          <TripMap
            origin={form.origin}
            destination={form.destination}
            stops={
              plan?.feasible
                ? plan.stops.map(({ station }) => ({
                    lat: station.lat,
                    lng: station.lng,
                    label: station.name ?? t("result.station"),
                  }))
                : null
            }
            road={plan?.road?.line}
            placing={nextEnd}
            onPick={handlePick}
          />
          {plan ? (
            <TripPlanResult
              plan={plan}
              onSave={(name) => void planner.save(name)}
              saveState={planner.saveState}
            />
          ) : null}
        </Stack>
        <SectionCard title={t("saved.title")}>
          <SavedTripsList
            trips={planner.savedTrips}
            error={planner.savedError}
            onRetry={() => void planner.reloadSaved()}
            onOpen={handleOpen}
            onDelete={planner.remove}
          />
        </SectionCard>
      </Box>
    </Box>
  );
}
