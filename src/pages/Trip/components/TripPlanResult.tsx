import { useState, type ReactNode } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  Link,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import DirectionsIcon from "@mui/icons-material/Directions";
import ErrorRoundedIcon from "@mui/icons-material/ErrorRounded";
import { useTranslation } from "react-i18next";
import { Link as RouterLink, type LinkProps } from "react-router";
import { serverMessage } from "../../../api/messages";
import type { PlanLeg, TripPlan, TripPoint } from "../../../api/trips";
import { StationCredit, StationLink, TrustBadge } from "../../../components";
import { CARD_SX, UI } from "../../../theme/theme";
import { formatDistance } from "../../../utils/distance";
import { formatDrive } from "../../../utils/time";
import { wayTo } from "../../Route/place";
import type { SaveState } from "../hooks/useTripPlanner";
import { pointLabel } from "../../../utils/places";
import { isUnreliable } from "../../../utils/trust";
import { TRIP_COLORS } from "../colors";

type TripPlanResultProps = {
  plan: TripPlan;
  onSave: (name: string) => void;
  saveState: SaveState;
};

const roadUrl = (plan: TripPlan) => {
  const at = ({ lat, lng }: TripPoint) => `${lat},${lng}`;
  const query = new URLSearchParams({
    api: "1",
    travelmode: "driving",
    origin: at(plan.origin),
    destination: at(plan.destination),
  });
  if (plan.stops.length) {
    query.set("waypoints", plan.stops.map((stop) => at(stop.station)).join("|"));
  }
  return `https://www.google.com/maps/dir/?${query}`;
};

function Step({
  pin,
  color,
  children,
}: {
  pin: string;
  color: string;
  children: ReactNode;
}) {
  return (
    <Stack component="li" direction="row" spacing={1.5}>
      <Box
        sx={{
          width: 28,
          height: 28,
          borderRadius: "50%",
          backgroundColor: color,
          color: "white",
          fontWeight: 800,
          fontSize: 13,
          display: "grid",
          placeItems: "center",
          flexShrink: 0,
        }}
      >
        {pin}
      </Box>
      <Box sx={{ minWidth: 0, pt: 0.25 }}>{children}</Box>
    </Stack>
  );
}

const Detail = ({ children }: { children: ReactNode }) => (
  <Typography variant="body2" sx={{ color: UI.text2 }}>
    {children}
  </Typography>
);

/** How far it is to the next stop, and how long it takes when that is known. */
const legText = ({ distanceKm, minutes }: PlanLeg) =>
  minutes === undefined
    ? formatDistance(distanceKm)
    : `${formatDistance(distanceKm)} (${formatDrive(minutes)})`;

const NEW_TAB = { target: "_blank", rel: "noopener noreferrer" };

/** The way to one of the places, from wherever the car is by then. */
function RouteLink({
  name,
  ...link
}: Pick<LinkProps, "to" | "state"> & { name: string }) {
  const { t } = useTranslation("trip");
  return (
    <Button
      component={RouterLink}
      {...link}
      size="small"
      startIcon={<DirectionsIcon />}
      aria-label={`${t("result.routeHere")}: ${name}`}
      sx={{ alignSelf: "flex-start", ml: -0.5, mt: 0.25 }}
    >
      {t("result.routeHere")}
    </Button>
  );
}

/** The planned trip, or why there is none. */
export default function TripPlanResult({
  plan,
  onSave,
  saveState,
}: TripPlanResultProps) {
  const { t } = useTranslation("trip");
  const [name, setName] = useState("");
  const percent = (value: number) => Math.round(value);
  const lastLeg = plan.legs[plan.legs.length - 1];

  return (
    <Stack component={Card} variant="outlined" spacing={2} sx={{ ...CARD_SX, p: 2.25 }}>
      <Stack
        direction="row"
        spacing={1}
        aria-live="polite"
        sx={{
          alignItems: "center",
          p: 1.5,
          borderRadius: 3,
          ...(plan.feasible
            ? {
                border: "1px solid rgba(46,125,50,0.3)",
                backgroundColor: "rgba(46,125,50,0.08)",
              }
            : {
                border: "1px solid rgba(211,47,47,0.3)",
                backgroundColor: "rgba(211,47,47,0.08)",
              }),
        }}
      >
        {plan.feasible ? (
          <CheckCircleRoundedIcon sx={{ color: "#2e7d32" }} />
        ) : (
          <ErrorRoundedIcon sx={{ color: UI.danger }} />
        )}
        <Box>
          <Typography component="h2" sx={{ fontWeight: 900, color: UI.text }}>
            {plan.feasible
              ? t("result.possible", { count: plan.totalStops })
              : t("result.impossible")}
          </Typography>
          {!plan.feasible && plan.reason ? (
            <Detail>{serverMessage({ message: plan.reason }, "")}</Detail>
          ) : null}
        </Box>
      </Stack>

      {plan.feasible ? (
        <>
          <Stack
            component="ol"
            role="list"
            spacing={1.75}
            sx={{ m: 0, p: 0, listStyle: "none" }}
          >
            <Step pin="A" color={TRIP_COLORS.origin}>
              <Typography sx={{ fontWeight: 800, color: UI.text }}>
                {pointLabel(plan.origin)}
              </Typography>
              <Detail>
                {t("result.leave", {
                  percent: percent(plan.params.startBatteryPercent),
                })}
              </Detail>
            </Step>
            {plan.stops.map((stop, index) => (
              <Step
                key={stop.station.id}
                pin={String(index + 1)}
                color={TRIP_COLORS.stop}
              >
                <StationLink
                  id={stop.station.id}
                  name={stop.station.name ?? t("result.station")}
                />
                <Detail>
                  {t("result.stop", {
                    distance: legText(plan.legs[index]),
                    arrive: percent(stop.arrivalBatteryPercent),
                    leave: percent(stop.departBatteryPercent),
                  })}
                </Detail>
                <Detail>
                  {[
                    stop.connectorType,
                    `${stop.powerKW} kW`,
                    stop.station.operator,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </Detail>
                <TrustBadge
                  score={stop.station.trustScore}
                  sampleCount={stop.station.trustSampleCount}
                  broken={stop.station.reportedBroken}
                />
                {isUnreliable(stop.station) ? (
                  <Detail>{t("result.unreliableStop")}</Detail>
                ) : null}
                <RouteLink
                  {...wayTo({ ...stop.station, name: stop.station.name ?? t("result.station") })}
                  name={stop.station.name ?? t("result.station")}
                />
              </Step>
            ))}
            <Step pin="B" color={TRIP_COLORS.destination}>
              <Typography sx={{ fontWeight: 800, color: UI.text }}>
                {pointLabel(plan.destination)}
              </Typography>
              {lastLeg ? (
                <Detail>
                  {t("result.arrive", {
                    distance: legText(lastLeg),
                    percent: percent(lastLeg.arrivalBatteryPercent),
                  })}
                </Detail>
              ) : null}
              <RouteLink
                to="/route"
                // Not in the address: it can be where somebody lives.
                state={{
                  to: {
                    lat: plan.destination.lat,
                    lng: plan.destination.lng,
                    name: pointLabel(plan.destination),
                  },
                }}
                name={pointLabel(plan.destination)}
              />
            </Step>
          </Stack>

          <Stack spacing={1}>
            <Detail>
              {plan.road
                ? t("result.measured", {
                    distance: formatDistance(plan.totalDistanceKm),
                    time: formatDrive(plan.road.minutes),
                  })
                : t("result.byRoad", {
                    distance: formatDistance(plan.totalDistanceKm),
                  })}
            </Detail>
            <Button
              component="a"
              href={roadUrl(plan)}
              target="_blank"
              rel="noopener noreferrer"
              variant="outlined"
              startIcon={<DirectionsIcon />}
            >
              {t("result.openMaps")}
            </Button>
            {plan.road ? (
              <Typography variant="caption" component="p" sx={{ color: UI.text2 }}>
                {t("result.roadSource")}{" "}
                <Link href="https://www.openstreetmap.org/copyright" {...NEW_TAB}>
                  OpenStreetMap
                </Link>
                . {t("result.roadWrong")}{" "}
                <Link href="https://www.openstreetmap.org/fixthemap" {...NEW_TAB}>
                  {t("result.roadReport")}
                </Link>
              </Typography>
            ) : null}
            {plan.stops.length ? <StationCredit /> : null}
          </Stack>

          {saveState.saved ? (
            <Alert severity="success" sx={{ borderRadius: 3 }}>
              {t("result.saved")}
            </Alert>
          ) : (
            <Stack
              component="form"
              spacing={1}
              onSubmit={(event) => {
                event.preventDefault();
                onSave(name.trim());
              }}
            >
              <Stack
                direction={{ xs: "column", sm: "row" }}
                spacing={1}
                sx={{ alignItems: { sm: "center" } }}
              >
                <TextField
                  size="small"
                  label={t("result.name")}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  fullWidth
                  slotProps={{ htmlInput: { maxLength: 120 } }}
                />
                <Button
                  type="submit"
                  variant="outlined"
                  disabled={saveState.saving}
                  sx={{ whiteSpace: "nowrap", flexShrink: 0 }}
                >
                  {saveState.saving ? t("result.saving") : t("result.save")}
                </Button>
              </Stack>
              {saveState.error ? (
                <Alert severity="error" sx={{ borderRadius: 3 }}>
                  {saveState.error}
                </Alert>
              ) : null}
            </Stack>
          )}
        </>
      ) : null}
    </Stack>
  );
}
