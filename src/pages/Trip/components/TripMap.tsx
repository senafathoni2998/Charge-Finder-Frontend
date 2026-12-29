import { useEffect, useMemo } from "react";
import { Box, Typography } from "@mui/material";
import { divIcon, latLngBounds } from "leaflet";
import {
  MapContainer,
  Marker,
  Polyline,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import { useTranslation } from "react-i18next";
import type { TripPoint } from "../../../api/trips";
import BaseTiles from "../../../components/Map/BaseTiles";
import { UI } from "../../../theme/theme";
import { pointLabel } from "../../../utils/places";
import { decodePolyline } from "../../../utils/polyline";
import { TRIP_COLORS } from "../colors";
import type { TripEnd } from "./TripForm";
import "leaflet/dist/leaflet.css";

export type MapStop = { lat: number; lng: number; label: string };

type TripMapProps = {
  origin: TripPoint | null;
  destination: TripPoint | null;
  /** The planned route goes through these. Null while there is no plan. */
  stops: MapStop[] | null;
  /** The road past them, as an encoded polyline, when that is known. */
  road?: string;
  /** The end that a tap on the map places. Null leaves taps alone. */
  placing: TripEnd | null;
  onPick: (lat: number, lng: number) => void;
};

const JAKARTA: [number, number] = [-6.2, 106.8167];

// Moves the map only when part of the trip is out of sight, so that placing a point
// by hand does not send the map somewhere else.
function KeepInView({ points }: { points: [number, number][] }) {
  const map = useMap();
  const key = JSON.stringify(points);
  useEffect(() => {
    const wanted = JSON.parse(key) as [number, number][];
    if (!wanted.length || map.getBounds().contains(latLngBounds(wanted))) return;
    if (wanted.length === 1) map.setView(wanted[0], 12, { animate: false });
    else map.fitBounds(wanted, { padding: [40, 40], animate: false });
  }, [map, key]);
  return null;
}

function TapToPlace({ onPick }: Pick<TripMapProps, "onPick">) {
  const handlers = useMemo(
    () => ({
      click: (event: { latlng: { lat: number; lng: number } }) =>
        onPick(event.latlng.lat, event.latlng.lng),
    }),
    [onPick],
  );
  useMapEvents(handlers);
  return null;
}

function Pin({
  at,
  text,
  color,
  label,
}: {
  at: [number, number];
  text: string;
  color: string;
  label: string;
}) {
  const icon = useMemo(
    () =>
      divIcon({
        className: "",
        iconSize: [28, 28],
        html: `<span style="display:grid;place-items:center;width:28px;height:28px;box-sizing:border-box;border:2px solid #fff;border-radius:50%;background:${color};color:#fff;font:800 13px/1 Helvetica,Arial,sans-serif;box-shadow:0 2px 8px rgba(10,10,16,.35)">${text}</span>`,
      }),
    [text, color],
  );
  return (
    // The plan next to the map says the same in words, so the pins stay out of the
    // way of the keyboard.
    <Marker position={at} icon={icon} keyboard={false}>
      <Tooltip>{label}</Tooltip>
    </Marker>
  );
}

/** The trip on a map: A, the numbered charging stops, and B. */
export default function TripMap({
  origin,
  destination,
  stops,
  road,
  placing,
  onPick,
}: TripMapProps) {
  const { t } = useTranslation("trip");
  const points = [origin, ...(stops ?? []), destination]
    .filter((point) => point !== null)
    .map(({ lat, lng }): [number, number] => [lat, lng]);

  return (
    <Box
      role="region"
      aria-label={t("map.label")}
      sx={{
        position: "relative",
        // Keeps the map's own layers under the app bar.
        zIndex: 0,
        height: { xs: 280, md: 420 },
        borderRadius: 4,
        overflow: "hidden",
        border: `1px solid ${UI.border2}`,
        "& .leaflet-container": {
          height: "100%",
          width: "100%",
          ...(placing && { cursor: "crosshair" }),
        },
      }}
    >
      <MapContainer
        center={points[0] ?? JAKARTA}
        zoom={11}
        // The page scrolls past the map.
        scrollWheelZoom={false}
      >
        <BaseTiles />
        <KeepInView points={points} />
        {placing ? <TapToPlace onPick={onPick} /> : null}
        {/* Dashed, it only connects the stops and does not follow the roads. */}
        {stops ? (
          <Polyline
            key={road ? "road" : "estimate"}
            positions={road ? decodePolyline(road) : points}
            pathOptions={{
              color: UI.brand,
              weight: 4,
              ...(!road && { dashArray: "2 10" }),
            }}
          />
        ) : null}
        {origin ? (
          <Pin
            at={[origin.lat, origin.lng]}
            text="A"
            color={TRIP_COLORS.origin}
            label={pointLabel(origin)}
          />
        ) : null}
        {stops?.map((stop, index) => (
          <Pin
            key={index}
            at={[stop.lat, stop.lng]}
            text={String(index + 1)}
            color={TRIP_COLORS.stop}
            label={stop.label}
          />
        ))}
        {destination ? (
          <Pin
            at={[destination.lat, destination.lng]}
            text="B"
            color={TRIP_COLORS.destination}
            label={pointLabel(destination)}
          />
        ) : null}
      </MapContainer>
      {placing ? (
        <Box
          sx={{
            position: "absolute",
            zIndex: 1000,
            top: 12,
            left: 56,
            right: 12,
            display: "flex",
            justifyContent: "center",
            pointerEvents: "none",
          }}
        >
          <Typography
            variant="body2"
            sx={{
              px: 1.5,
              py: 0.75,
              borderRadius: 3,
              backgroundColor: UI.surface,
              boxShadow: UI.shadow,
              color: UI.text,
              fontWeight: 700,
            }}
          >
            {t(placing === "origin" ? "map.placeOrigin" : "map.placeDestination")}
          </Typography>
        </Box>
      ) : null}
    </Box>
  );
}
