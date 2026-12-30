import { useCallback, useState, type ReactNode } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  InputAdornment,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import DirectionsIcon from "@mui/icons-material/Directions";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { fetchStations } from "../../../api/stations";
import { StationCredit, StationLink, TrustBadge } from "../../../components";
import type { UserCar } from "../../../features/auth/authSlice";
import { useOnlineStatus } from "../../../hooks/useOnlineStatus";
import { useRequest } from "../../../hooks/useRequest";
import type { ConnectorType, Station } from "../../../models/model";
import { UI } from "../../../theme/theme";
import { formatDistance } from "../../../utils/distance";
import { formatAmount, parseAmount } from "../../../utils/energy";
import { loadNearbyStations } from "../../../utils/nearbyStationsCache";
import { formatTimeAgo } from "../../../utils/time";
import { buildMapsUrl, wayTo } from "../../Route/place";
import { findReachable, type Reachable } from "../reach";
import StationFacts from "./StationFacts";

// Further than a driver with little left can go, so another number needs no new search.
const SEARCH_RADIUS_KM = 100;
const MAX_RANGE_KM = 2000;

type LatLng = { lat: number; lng: number };

type LowBatteryDialogProps = {
  open: boolean;
  onClose: () => void;
  /** The car in use. A guest has none, and then no plug is ruled out. */
  car: UserCar | null;
  location: { loc: LatLng | null; loading: boolean; error: string | null };
  onLocate: () => void;
};

/**
 * For a driver who is running out: where can I still get to, and does it work there?
 *
 * It does not choose between the closest station and the closest one that is reported
 * as working. Driving past the first can take the last of the battery, and driving to
 * it can be for nothing. Only the driver can weigh that.
 */
export default function LowBatteryDialog({
  open,
  onClose,
  ...rest
}: LowBatteryDialogProps) {
  const { t } = useTranslation("mainPage");
  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby="low-battery-title"
    >
      <DialogTitle id="low-battery-title">{t("lowBattery.title")}</DialogTitle>
      <DialogContent>
        <LowBatteryBody {...rest} />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t("common:actions.close")}</Button>
      </DialogActions>
    </Dialog>
  );
}

function LowBatteryBody({
  car,
  location: { loc, loading, error },
  onLocate,
}: Omit<LowBatteryDialogProps, "open" | "onClose">) {
  const { t } = useTranslation("mainPage");
  // Not filled in from the battery level that is saved with the car. That is from the last
  // charge, so it is too high when it matters.
  const [text, setText] = useState("");
  const km = parseAmount(text);
  const rangeKm = km >= 0 && km <= MAX_RANGE_KM ? km : null;
  const invalid = Boolean(text.trim()) && rangeKm === null;

  return (
    <Stack spacing={2}>
      <TextField
        label={t("lowBattery.range")}
        value={text}
        onChange={(event) => setText(event.target.value)}
        error={invalid}
        helperText={t(invalid ? "lowBattery.rangeInvalid" : "lowBattery.rangeHint")}
        slotProps={{
          htmlInput: { inputMode: "decimal" },
          input: { endAdornment: <InputAdornment position="end">km</InputAdornment> },
        }}
        sx={{ mt: 1 }}
      />
      {loc && error ? (
        <Alert severity="warning">{t("lowBattery.oldLocation")}</Alert>
      ) : null}
      {loc ? (
        <Results
          lat={loc.lat}
          lng={loc.lng}
          rangeKm={rangeKm}
          plugs={car?.connectorTypes ?? []}
        />
      ) : loading ? (
        <Waiting>{t("lowBattery.locating")}</Waiting>
      ) : (
        <Problem
          action={{ label: t("map.useMyLocation"), onClick: onLocate }}
        >
          {error ?? t("lowBattery.needsLocation")}
        </Problem>
      )}
    </Stack>
  );
}

function Waiting({ children }: { children: string }) {
  return (
    <Stack role="status" direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
      <CircularProgress size={18} />
      <Typography variant="body2" sx={{ fontWeight: 700 }}>
        {children}
      </Typography>
    </Stack>
  );
}

function Problem({
  children,
  action,
}: {
  children: string;
  action: { label: string; onClick: () => void };
}) {
  return (
    <Stack spacing={1} sx={{ alignItems: "flex-start" }}>
      <Typography variant="body2" sx={{ fontWeight: 700 }}>
        {children}
      </Typography>
      <Button variant="outlined" onClick={action.onClick}>
        {action.label}
      </Button>
    </Stack>
  );
}

/** What is around here, or the last that was seen of it when there is no connection. */
const loadStations = async (
  from: LatLng,
  connectorTypes: string,
  signal?: AbortSignal,
) => {
  const { ok, stations, savedAt } = await fetchStations({
    ...from,
    kind: "real",
    radiusKm: SEARCH_RADIUS_KM,
    connectorTypes,
    fresh: true,
    signal,
  });
  if (ok) return { ok, stations, savedAt };
  const saved = loadNearbyStations("real");
  return {
    ok: saved !== null,
    stations: saved?.stations ?? [],
    savedAt: saved?.savedAt,
  };
};

function Results({
  lat,
  lng,
  rangeKm,
  plugs,
}: LatLng & { rangeKm: number | null; plugs: ConnectorType[] }) {
  const { t } = useTranslation("mainPage");
  // As text, because the list itself is another one every time the car is looked up again.
  const connectorTypes = plugs.join();
  const { result, reload } = useRequest(
    useCallback(
      (signal?: AbortSignal) => loadStations({ lat, lng }, connectorTypes, signal),
      [lat, lng, connectorTypes],
    ),
  );

  if (!result) return <Waiting>{t("stations.loading")}</Waiting>;
  if (!result.ok) {
    return (
      <Problem action={{ label: t("stations.retry"), onClick: reload }}>
        {t("stations.error")}
      </Problem>
    );
  }

  const { count, closest, nearest, proven, others } = findReachable(
    result.stations,
    { from: { lat, lng }, rangeKm, plugs },
  );
  const isProven = nearest !== null && nearest === proven;
  const nearestTitle =
    nearest === closest
      ? isProven
        ? "lowBattery.nearestProven"
        : "lowBattery.nearest"
      : isProven
        ? "lowBattery.proven"
        : "lowBattery.nearestUsable";

  return (
    <Stack spacing={2}>
      {result.savedAt ? (
        <Alert severity="warning">
          {t("lowBattery.saved", { time: formatTimeAgo(result.savedAt) })}
        </Alert>
      ) : null}
      <Typography role="status" sx={{ fontWeight: 800, color: UI.text }}>
        {count
          ? t(rangeKm === null ? "lowBattery.countAll" : "lowBattery.count", { count })
          : t(result.savedAt ? "lowBattery.noneSaved" : "lowBattery.none", {
              distance: `${formatAmount((closest && rangeKm) ?? SEARCH_RADIUS_KM)} km`,
            })}
      </Typography>
      {closest ? (
        <Typography variant="body2" sx={{ color: UI.text2 }}>
          {t("lowBattery.portsUnknown")}
        </Typography>
      ) : null}
      {count && !nearest ? (
        <Typography variant="body2" sx={{ color: UI.text2 }}>
          {t("lowBattery.noneUsable")}
        </Typography>
      ) : null}
      {!count && closest && closest !== nearest ? (
        <Choice
          title={t("lowBattery.nearest")}
          choice={closest}
          rangeKm={rangeKm}
        />
      ) : null}
      {nearest ? (
        <Choice title={t(nearestTitle)} choice={nearest} rangeKm={rangeKm} />
      ) : null}
      {proven && !isProven ? (
        <Choice
          title={t("lowBattery.proven")}
          choice={proven}
          rangeKm={rangeKm}
        />
      ) : null}
      {others.length ? (
        <Box>
          <Typography
            id="low-battery-others"
            variant="body2"
            sx={{ fontWeight: 800, color: UI.text2 }}
          >
            {t(rangeKm === null ? "lowBattery.othersAll" : "lowBattery.others")}
          </Typography>
          <Stack
            component="ul"
            aria-labelledby="low-battery-others"
            spacing={1.25}
            sx={{ m: 0, mt: 1, p: 0, listStyle: "none" }}
          >
            {others.map(({ station, roadKm }) => (
              <Box component="li" key={station.id}>
                <StationLink id={station.id} name={station.name} />
                <Facts>
                  <Typography variant="body2" sx={{ color: UI.text2 }}>
                    {t("lowBattery.road", { distance: formatDistance(roadKm) })}
                  </Typography>
                  <State station={station} />
                </Facts>
              </Box>
            ))}
          </Stack>
        </Box>
      ) : null}
      {closest ? <StationCredit /> : null}
    </Stack>
  );
}

const Facts = ({ children }: { children: ReactNode }) => (
  <Stack
    direction="row"
    spacing={1}
    useFlexGap
    sx={{ alignItems: "center", flexWrap: "wrap" }}
  >
    {children}
  </Stack>
);

/** Whether somebody can charge there, as far as anybody knows. */
const State = ({ station }: { station: Station }) => (
  <>
    <StationFacts station={station} />
    <TrustBadge
      score={station.trustScore}
      sampleCount={station.trustSampleCount}
      broken={station.reportedBroken}
    />
  </>
);

function Choice({
  title,
  choice: { station, roadKm },
  rangeKm,
}: {
  title: string;
  choice: Reachable;
  rangeKm: number | null;
}) {
  const { t } = useTranslation("mainPage");
  const isOnline = useOnlineStatus();
  const distance = formatDistance(roadKm);
  const left = rangeKm === null ? null : rangeKm - roadKm;
  const hasReports = station.trustScore != null || station.trustSampleCount;

  return (
    <Box
      component="section"
      aria-label={title}
      sx={{
        p: 2,
        borderRadius: 3,
        border: `1px solid ${UI.border2}`,
      }}
    >
      <Stack spacing={1}>
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 800, color: UI.text2 }}>
            {title}
          </Typography>
          <StationLink id={station.id} name={station.name} />
          <Typography variant="body2" sx={{ color: UI.text }}>
            {left === null
              ? t("lowBattery.road", { distance })
              : left >= 0
                ? t("lowBattery.roadLeft", { distance, left: formatDistance(left) })
                : t("lowBattery.roadShort", {
                    distance,
                    short: formatDistance(-left),
                  })}
          </Typography>
        </Box>
        <Facts>
          <State station={station} />
        </Facts>
        {hasReports ? null : (
          <Typography variant="body2" sx={{ color: UI.text2 }}>
            {t("lowBattery.noReports")}
          </Typography>
        )}
        {isOnline ? (
          <Button
            variant="contained"
            component={Link}
            {...wayTo(station)}
            startIcon={<DirectionsIcon />}
            sx={{ alignSelf: "flex-start" }}
          >
            {t("station.route")}
          </Button>
        ) : (
          // This list works without a connection. The page for the way does not.
          <Button
            variant="contained"
            component="a"
            href={buildMapsUrl(station)}
            target="_blank"
            rel="noopener noreferrer"
            startIcon={<DirectionsIcon />}
            sx={{ alignSelf: "flex-start" }}
          >
            {t("route:openMaps")}
          </Button>
        )}
      </Stack>
    </Box>
  );
}
