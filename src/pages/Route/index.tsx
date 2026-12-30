import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CircularProgress,
  Link,
  Stack,
  Typography,
} from "@mui/material";
import NavigationIcon from "@mui/icons-material/Navigation";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import { useTranslation } from "react-i18next";
import {
  Link as RouterLink,
  Navigate,
  useBlocker,
  useLocation,
  useParams,
  type BlockerFunction,
} from "react-router";
import { LoadError, Tag } from "../../components";
import { useCars } from "../../hooks/useCars";
import { CARD_SX, UI } from "../../theme/theme";
import { batteryAfter } from "../../utils/cars";
import { formatDistance } from "../../utils/distance";
import { isReal } from "../../utils/stations";
import { formatClock, formatDrive } from "../../utils/time";
import { useStationData } from "../StationDetail/hooks/useStationData";
import Guidance from "./components/Guidance";
import RouteMap from "./components/RouteMap";
import StepIcon from "./components/StepIcon";
import { trackOf } from "./guidance";
import { useVoice } from "./hooks/useVoice";
import { useWay, type FoundWay } from "./hooks/useWay";
import { buildMapsUrl, readPlace, type Place } from "./place";

const LOW_PERCENT = 10;
const NEW_TAB = { target: "_blank", rel: "noopener noreferrer" };

/** How to get to a station, or to a place that another page passed on. */
export default function RoutePage() {
  const { id } = useParams();
  // Another place is another page. Nothing of the previous one carries over.
  return id ? <ToStation key={id} id={id} /> : <ToPlace />;
}

function ToStation({ id }: { id: string }) {
  const { state } = useLocation();
  const { station, problem } = useStationData(id);
  // The page before this one knew where it is.
  const known = useMemo(() => readPlace(state), [state]);
  const { lat, lng, name } = station ?? known ?? {};
  const isRealStation = station ? isReal(station) : undefined;
  const to = useMemo<Place | null>(
    () =>
      lat === undefined || lng === undefined || name === undefined
        ? null
        : { lat, lng, name, stationId: id, isReal: isRealStation },
    [lat, lng, name, id, isRealStation],
  );
  // Its own page says what is wrong, and that some are not there any more.
  if ((problem && !known) || station?.source?.gone) {
    return <Navigate to={`/station/${id}`} replace />;
  }
  return to ? <WayTo to={to} /> : <Waiting />;
}

function ToPlace() {
  const { state } = useLocation();
  const to = useMemo(() => readPlace(state), [state]);
  return to ? <WayTo to={to} /> : <Navigate to="/" replace />;
}

function Waiting({ text }: { text?: string }) {
  return (
    <Stack
      role="status"
      direction="row"
      spacing={1.5}
      sx={{ alignItems: "center", justifyContent: "center", p: 4 }}
    >
      <CircularProgress size={24} />
      {text ? <Typography sx={{ color: UI.text2 }}>{text}</Typography> : null}
    </Stack>
  );
}

function WayTo({ to }: { to: Place }) {
  const { t } = useTranslation("route");
  const { way, retry } = useWay(to);

  return (
    <Box sx={{ maxWidth: 1200, mx: "auto", px: { xs: 2, md: 3 }, py: { xs: 2, md: 3 } }}>
      <Box component="header" sx={{ mb: 2 }}>
        <Typography component="h1" sx={{ fontWeight: 950, fontSize: 24, color: UI.text }}>
          {to.stationId ? (
            <Link
              component={RouterLink}
              to={`/station/${to.stationId}`}
              color="inherit"
              underline="hover"
            >
              {to.name}
            </Link>
          ) : (
            to.name
          )}
        </Typography>
      </Box>
      {way.kind === "found" ? (
        <Found to={to} first={way} />
      ) : (
        <Stack spacing={2} sx={{ maxWidth: 560 }}>
          {"error" in way ? (
            <LoadError message={way.error} onRetry={retry} />
          ) : (
            <Waiting text={t(way.kind)} />
          )}
          <MapsButton to={to} />
        </Stack>
      )}
    </Box>
  );
}

/** For who wants to see the traffic jams, and when this app does not know the way. */
function MapsButton({ to }: { to: Place }) {
  const { t } = useTranslation("route");
  return (
    <Box>
      <Button
        component="a"
        href={buildMapsUrl(to)}
        {...NEW_TAB}
        variant="text"
        endIcon={<OpenInNewIcon fontSize="small" />}
        sx={{ px: 0 }}
      >
        {t("openMaps")}
      </Button>
      <Typography variant="body2" sx={{ color: UI.text2 }}>
        {t("mapsWhy")}
      </Typography>
    </Box>
  );
}

function Found({
  to,
  first,
}: {
  to: Place;
  first: FoundWay;
}) {
  const { t } = useTranslation("route");
  const { activeCar } = useCars();
  const voice = useVoice();
  const [isGuiding, setIsGuiding] = useState(false);
  // A car that left it has another one by now. That is where it goes on next time.
  const [way, setWay] = useState(first);
  const { directions, foundAt } = way;
  const track = useMemo(() => trackOf(directions, to), [directions, to]);
  const { km, minutes, toll, ferry, steps } = directions;
  const battery = batteryAfter(activeCar, km);

  // Back closes what covers the page, and does not leave the page itself. On a phone it is
  // also what happens to somebody who moves the map from the edge of the screen.
  const blocker = useBlocker(
    useCallback<BlockerFunction>(
      ({ historyAction }) => {
        if (!isGuiding || historyAction !== "POP") return false;
        setIsGuiding(false);
        return true;
      },
      [isGuiding],
    ),
  );
  useEffect(() => {
    if (blocker.state === "blocked") blocker.reset();
  }, [blocker]);

  const handleStart = () => {
    // Right here: an iPhone only lets a page speak that was just tapped.
    voice.speak(steps[0].now);
    setIsGuiding(true);
  };

  return (
    <Box
      sx={{
        display: "grid",
        gap: 2,
        alignItems: "start",
        gridTemplateColumns: {
          xs: "minmax(0, 1fr)",
          md: "minmax(0, 1fr) minmax(0, 1.4fr)",
        },
      }}
    >
      <Box
        sx={{
          height: { xs: 260, md: 520 },
          order: { md: 2 },
          borderRadius: 4,
          overflow: "hidden",
          border: `1px solid ${UI.border2}`,
        }}
      >
        <RouteMap track={track} />
      </Box>

      <Stack component={Card} variant="outlined" spacing={2} sx={{ ...CARD_SX, p: 2.25 }}>
        <Box>
          <Typography component="p" sx={{ fontWeight: 900, fontSize: 20, color: UI.text }}>
            {t("summary", { distance: formatDistance(km), time: formatDrive(minutes) })}
          </Typography>
          <Typography variant="body2" sx={{ color: UI.text2 }}>
            {t("arrival", {
              clock: formatClock(new Date(foundAt + minutes * 60_000).toISOString()),
            })}{" "}
            {t("noTraffic")}
          </Typography>
        </Box>
        {toll || ferry ? (
          <Stack direction="row" spacing={1}>
            {toll ? <Tag label={t("toll")} /> : null}
            {ferry ? <Tag label={t("ferry")} /> : null}
          </Stack>
        ) : null}
        <Battery percent={battery} />

        <Box>
          <Stack direction="row" spacing={1.25} sx={{ alignItems: "center" }}>
            <Button
              variant="contained"
              size="large"
              startIcon={<NavigationIcon />}
              onClick={handleStart}
            >
              {t("start")}
            </Button>
            <Tag label={t("trial")} tone="brand" />
          </Stack>
          <Typography variant="body2" sx={{ color: UI.text2, mt: 1 }}>
            {t("before")}
          </Typography>
        </Box>

        <Box>
          <Typography component="h2" sx={{ fontWeight: 900, color: UI.text, mb: 1 }}>
            {t("steps")}
          </Typography>
          <Stack
            component="ol"
            role="list"
            spacing={1.25}
            sx={{ m: 0, p: 0, listStyle: "none" }}
          >
            {steps.map((step, index) => (
              <Stack key={index} component="li" direction="row" spacing={1.25}>
                <StepIcon kind={step.kind} sx={{ color: UI.brand, mt: 0.25 }} />
                <Typography sx={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
                  {step.text}
                </Typography>
                {step.km ? (
                  <Typography variant="body2" sx={{ color: UI.text2, flexShrink: 0, mt: 0.25 }}>
                    {formatDistance(step.km)}
                  </Typography>
                ) : null}
              </Stack>
            ))}
          </Stack>
        </Box>

        <MapsButton to={to} />
        <Typography variant="caption" component="p" sx={{ color: UI.text2 }}>
          {t("source")}{" "}
          <Link href="https://valhalla.github.io/valhalla/" {...NEW_TAB}>
            Valhalla
          </Link>
          ,{" "}
          <Link href="https://www.openstreetmap.org/copyright" {...NEW_TAB}>
            OpenStreetMap
          </Link>
          . {t("trip:result.roadWrong")}{" "}
          <Link href="https://www.openstreetmap.org/fixthemap" {...NEW_TAB}>
            {t("trip:result.roadReport")}
          </Link>
        </Typography>
      </Stack>

      {isGuiding ? (
        <Guidance
          to={to}
          way={way}
          voice={voice}
          onFound={setWay}
          onEnd={() => setIsGuiding(false)}
        />
      ) : null}
    </Box>
  );
}

/** Whether the car gets there, as far as the app knows what is in its battery. */
function Battery({ percent }: { percent: number | null }) {
  const { t } = useTranslation("route");
  if (percent === null) return null;
  const whole = Math.round(percent);
  if (whole >= LOW_PERCENT) {
    return <Typography>{t("battery", { percent: whole })}</Typography>;
  }
  return (
    <Alert severity="warning" sx={{ borderRadius: 3 }}>
      {whole > 0 ? t("batteryLow", { percent: whole }) : t("batteryShort")}{" "}
      <Link component={RouterLink} to="/trip" color="inherit">
        {t("planStops")}
      </Link>
    </Alert>
  );
}
