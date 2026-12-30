import {
  useCallback,
  useEffect,
  useEffectEvent,
  useReducer,
  useState,
  type ReactNode,
} from "react";
import { Box, Button, Dialog, Link, Stack, Typography } from "@mui/material";
import MyLocationIcon from "@mui/icons-material/MyLocation";
import VolumeOffIcon from "@mui/icons-material/VolumeOff";
import VolumeUpIcon from "@mui/icons-material/VolumeUp";
import { useTranslation } from "react-i18next";
import { Link as RouterLink } from "react-router";
import { fetchDirections, type Directions, type StepKind } from "../../../api/directions";
import { UI } from "../../../theme/theme";
import { formatDistance } from "../../../utils/distance";
import { formatClock, formatDrive } from "../../../utils/time";
import { secondsLeft } from "../guidance";
import { guide, newGuide, stateOf, type Speech } from "../guide";
import { useFreeOrientation } from "../hooks/useFreeOrientation";
import type { useVoice } from "../hooks/useVoice";
import type { FoundWay } from "../hooks/useWay";
import { useWakeLock } from "../hooks/useWakeLock";
import { useWatchPosition } from "../hooks/useWatchPosition";
import { sentenceFor } from "../sentences";
import { buildMapsUrl, type Place } from "../place";
import RouteMap from "./RouteMap";
import StepIcon from "./StepIcon";

const QUIET_AFTER_MS = 10_000;
const RECENTER_AFTER_MS = 10_000;
/** Turns that are closer together than this are shown together. */
const TOGETHER_M = 300;
// Dark, to be read at arm's length with the sun on it.
const PANEL = "#241663";
// A phone that lies on its side has no room above the map.
const SIDEWAYS = "@media (orientation: landscape) and (max-height: 560px)";

/** The driver's screen: the next turn, the car on the map, and how far it still is. */
export default function Guidance({
  to,
  way,
  voice,
  onFound,
  onEnd,
}: {
  to: Place;
  way: FoundWay;
  voice: ReturnType<typeof useVoice>;
  /** The car left the way, and follows this one now. */
  onFound: (way: FoundWay) => void;
  onEnd: () => void;
}) {
  const { t } = useTranslation("route");
  const [state, dispatch] = useReducer(guide, { ...way, to }, newGuide);
  const status = stateOf(state);
  const isOver = status === "arrived";
  const { track, drive, say, ask, directions } = state;
  const { lat, lng } = to;

  const isRefused = useWatchPosition(!isOver, (fix) => dispatch({ type: "fix", fix }));
  const isScreenKept = useWakeLock(!isOver);
  useFreeOrientation();

  const speak = useEffectEvent((speech: Speech) =>
    voice.speak(sentenceFor(t, speech, track)),
  );
  useEffect(() => {
    if (say) speak(say);
  }, [say]);

  useEffect(() => {
    if (!ask) return;
    const controller = new AbortController();
    void fetchDirections(ask.from, { lat, lng }, {
      heading: ask.heading,
      signal: controller.signal,
    }).then((result) => {
      if (controller.signal.aborted) return;
      dispatch(
        result.ok
          ? { type: "found", ask, directions: result.directions }
          : { type: "failed", ask },
      );
    });
    return () => controller.abort();
  }, [ask, lat, lng]);

  const tellFound = useEffectEvent((found: Directions) => {
    if (found !== way.directions) {
      onFound({ directions: found, from: track.from ?? to, foundAt: Date.now() });
    }
  });
  useEffect(() => {
    tellFound(directions);
  }, [directions]);

  const heardAt = drive.at;
  useEffect(() => {
    if (isOver) return;
    const timer = setTimeout(() => dispatch({ type: "quiet" }), QUIET_AFTER_MS);
    return () => clearTimeout(timer);
  }, [heardAt, isOver]);

  // Whoever looks around on the map cannot be asked to bring it back while driving.
  const [isFollowing, setIsFollowing] = useState(true);
  const [movedAt, setMovedAt] = useState(0);
  const handleLeave = useCallback(() => {
    setIsFollowing(false);
    setMovedAt(Date.now());
  }, []);
  useEffect(() => {
    if (isFollowing) return;
    const timer = setTimeout(() => setIsFollowing(true), RECENTER_AFTER_MS);
    return () => clearTimeout(timer);
  }, [isFollowing, movedAt]);

  const { turns } = track;
  const next = turns[drive.next];
  const after = turns[drive.next + 1];
  const left = next.metres - drive.metres;
  const isShortAfter = after && after.metres - next.metres < TOGETHER_M;
  const seconds = secondsLeft(track, drive.metres);
  /** What somebody wants to hear who turns the voice on. */
  const current =
    status === "driving"
      ? sentenceFor(t, { kind: "early", turn: drive.next, metres: left }, track)
      : t("voice.on");

  const panel = (() => {
    switch (status) {
      case "arrived":
        return (
          <Panel kind="arrive" title={t("guide.arrived")} text={to.name}>
            <Arrived to={to} onEnd={onEnd} />
          </Panel>
        );
      case "away":
        return (
          <Panel
            title={t("guide.away")}
            text={t(state.isAsking ? "guide.asking" : "guide.followSigns")}
          >
            {state.rerouting.gaveUp && !state.isAsking ? (
              <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
                <Button
                  variant="contained"
                  onClick={() => dispatch({ type: "again" })}
                  sx={{ minHeight: 48 }}
                >
                  {t("common:actions.retry")}
                </Button>
                <MapsLink to={to} />
              </Stack>
            ) : null}
          </Panel>
        );
      case "joining":
        return (
          <Panel
            kind="start"
            title={t("guide.joining", { distance: formatDistance(drive.off / 1000) })}
            text={turns[0].text}
          />
        );
      case "waiting":
        return (
          <Panel
            title={t("guide.waiting")}
            text={
              isRefused
                ? t("guide.refused")
                : state.isRough
                  ? t("guide.rough")
                  : (drive.joined ? next : turns[0]).text
            }
            isFaint={!isRefused && !state.isRough}
          >
            {isRefused ? <MapsLink to={to} /> : null}
          </Panel>
        );
      default:
        return (
          <Panel
            kind={next.kind}
            title={formatDistance(Math.max(0, left) / 1000) ?? ""}
            text={next.text}
            then={isShortAfter ? t("guide.then", { step: after.text }) : undefined}
          />
        );
    }
  })();

  return (
    <Dialog
      fullScreen
      open
      transitionDuration={0}
      onClose={onEnd}
      slotProps={{
        paper: {
          "aria-label": t("guide.label", { name: to.name }),
          // All of the screen. Other dialogs have a border and a margin.
          sx: (theme) => {
            const all = { m: 0, width: "100%", maxHeight: "none" };
            return {
              backgroundColor: PANEL,
              border: 0,
              borderRadius: 0,
              ...all,
              // The theme has its own for phones.
              [theme.breakpoints.down("sm")]: all,
            };
          },
        },
      }}
    >
      <Box
        sx={{
          height: "100dvh",
          display: "grid",
          gridTemplateRows: "auto minmax(0, 1fr) auto",
          gridTemplateAreas: '"turn" "map" "trip"',
          [SIDEWAYS]: {
            gridTemplateColumns: "minmax(280px, 42%) minmax(0, 1fr)",
            gridTemplateRows: "minmax(0, 1fr) auto",
            gridTemplateAreas: '"turn map" "trip map"',
          },
        }}
      >
        <Box
          sx={{
            gridArea: "turn",
            overflowY: "auto",
            color: "white",
            p: 2,
            pt: "calc(16px + env(safe-area-inset-top))",
            pl: "calc(16px + env(safe-area-inset-left))",
          }}
          // The voice says it already.
          aria-live={voice.isMuted || !voice.isAvailable ? "polite" : "off"}
        >
          {panel}
        </Box>

        <Box sx={{ gridArea: "map", position: "relative" }}>
          <RouteMap
            track={track}
            car={state.car ?? null}
            passed={drive.metres}
            isFollowing={isFollowing}
            onLeave={handleLeave}
          />
          {isFollowing || !state.car ? null : (
            <Button
              variant="contained"
              startIcon={<MyLocationIcon />}
              onClick={() => setIsFollowing(true)}
              sx={{
                position: "absolute",
                bottom: 24,
                left: "50%",
                transform: "translateX(-50%)",
                whiteSpace: "nowrap",
                minHeight: 48,
              }}
            >
              {t("guide.recenter")}
            </Button>
          )}
        </Box>

        <Stack
          spacing={1.25}
          sx={{
            gridArea: "trip",
            backgroundColor: UI.surface,
            p: 1.5,
            pb: "calc(12px + env(safe-area-inset-bottom))",
            pl: "calc(12px + env(safe-area-inset-left))",
          }}
        >
          {isOver ? null : (
            <>
              <Stack component="dl" direction="row" sx={{ m: 0 }}>
                <Fact label={t("guide.left")}>
                  {formatDistance((track.total - drive.metres) / 1000)}
                </Fact>
                <Fact label={t("guide.time")}>{formatDrive(seconds / 60)}</Fact>
                <Fact label={t("guide.clock")}>
                  {formatClock(
                    new Date((heardAt ?? way.foundAt) + seconds * 1000).toISOString(),
                  )}
                </Fact>
              </Stack>
              {isScreenKept ? null : (
                <Typography variant="body2" sx={{ color: UI.text2 }}>
                  {t("guide.screen")}
                </Typography>
              )}
              {voice.isAvailable ? null : (
                <Typography variant="body2" sx={{ color: UI.text2 }}>
                  {t("guide.noVoice")}
                </Typography>
              )}
            </>
          )}
          <Stack direction="row" spacing={1}>
            {isOver ? null : (
              <Button
                variant="outlined"
                fullWidth
                disabled={!voice.isAvailable}
                startIcon={voice.isMuted ? <VolumeUpIcon /> : <VolumeOffIcon />}
                onClick={() => voice.setMuted(!voice.isMuted, current)}
                sx={{ minHeight: 48 }}
              >
                {t(voice.isMuted ? "guide.voiceOn" : "guide.voiceOff")}
              </Button>
            )}
            <Button
              variant="outlined"
              color={isOver ? "primary" : "error"}
              fullWidth
              onClick={onEnd}
              sx={{ minHeight: 48 }}
            >
              {t(isOver ? "guide.done" : "guide.end")}
            </Button>
          </Stack>
        </Stack>
      </Box>
    </Dialog>
  );
}

/** What the driver has to do now, large enough for a glance. */
function Panel({
  kind,
  title,
  text,
  then,
  isFaint,
  children,
}: {
  kind?: StepKind;
  title: string;
  text: string;
  then?: string;
  isFaint?: boolean;
  children?: ReactNode;
}) {
  return (
    <Stack spacing={1}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
        {kind ? <StepIcon kind={kind} sx={{ fontSize: 56 }} /> : null}
        <Typography component="p" sx={{ fontWeight: 900, fontSize: 34, lineHeight: 1.1 }}>
          {title}
        </Typography>
      </Stack>
      <Typography
        component="p"
        sx={{
          fontWeight: 700,
          fontSize: 21,
          lineHeight: 1.25,
          overflowWrap: "anywhere",
          opacity: isFaint ? 0.7 : 1,
        }}
      >
        {text}
      </Typography>
      {then ? (
        <Typography component="p" sx={{ opacity: 0.85, overflowWrap: "anywhere" }}>
          {then}
        </Typography>
      ) : null}
      {children}
    </Stack>
  );
}

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <Box sx={{ flex: 1, minWidth: 0, textAlign: "center" }}>
    <Typography component="dt" variant="caption" sx={{ color: UI.text2 }}>
      {label}
    </Typography>
    <Typography component="dd" sx={{ m: 0, fontWeight: 900, color: UI.text }}>
      {children}
    </Typography>
  </Box>
);

const MapsLink = ({ to }: { to: Place }) => {
  const { t } = useTranslation("route");
  return (
    <Link
      href={buildMapsUrl(to)}
      target="_blank"
      rel="noopener noreferrer"
      variant="body1"
      sx={{ color: "inherit", minHeight: 48, display: "inline-flex", alignItems: "center" }}
    >
      {t("openMaps")}
    </Link>
  );
};

/** What somebody came for. This app cannot start a charger that is really there. */
function Arrived({ to, onEnd }: { to: Place; onEnd: () => void }) {
  const { t } = useTranslation("route");
  if (!to.stationId) return null;
  return (
    <Button
      variant="contained"
      component={RouterLink}
      to={`/station/${to.stationId}`}
      onClick={onEnd}
      sx={{ minHeight: 48, alignSelf: "flex-start" }}
    >
      {t(to.isReal ? "guide.report" : "guide.charge")}
    </Button>
  );
}
