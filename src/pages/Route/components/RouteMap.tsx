import { useEffect, useMemo } from "react";
import { Box } from "@mui/material";
import { divIcon, latLngBounds } from "leaflet";
import { MapContainer, Marker, Polyline, useMap, useMapEvents } from "react-leaflet";
import { useTranslation } from "react-i18next";
import BaseTiles from "../../../components/Map/BaseTiles";
import { UI } from "../../../theme/theme";
import { USER_COLOR } from "../../../utils/map";
import { placeOn, type Track } from "../guidance";
import "leaflet/dist/leaflet.css";

type LatLng = { lat: number; lng: number };
export type Car = LatLng & { heading: number | null };

const CLOSE = 17;
const BEHIND_COLOR = "#8A90A0";
const DESTINATION_COLOR = "#C62828";

const dot = (color: string) =>
  divIcon({
    className: "",
    iconSize: [22, 22],
    html: `<span style="display:block;width:22px;height:22px;box-sizing:border-box;border:4px solid #fff;border-radius:50%;background:${color};box-shadow:0 2px 8px rgba(10,10,16,.35)"></span>`,
  });
const START = dot(USER_COLOR);
const DESTINATION = dot(DESTINATION_COLOR);

/** Points the way the car goes. A dot when nobody knows that. */
const carIcon = (heading: number | null) =>
  heading === null
    ? dot(USER_COLOR)
    : divIcon({
        className: "",
        iconSize: [44, 44],
        html: `<svg viewBox="0 0 24 24" width="44" height="44" style="display:block;transform:rotate(${heading}deg);filter:drop-shadow(0 2px 4px rgba(10,10,16,.45))"><path d="M12 2 4.5 20.3l.7.7L12 18l6.8 3 .7-.7z" fill="${USER_COLOR}" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
      });

function ShowAll({ points }: { points: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length) {
      map.fitBounds(latLngBounds(points), { padding: [36, 36], animate: false });
    }
  }, [map, points]);
  return null;
}

/** Leaflet only notices that the window changes, not that a panel next to it does. */
function KeepSize() {
  const map = useMap();
  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => map.invalidateSize({ animate: false }));
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
}

function Follow({
  car,
  isFollowing,
  onLeave,
}: {
  car: LatLng;
  isFollowing: boolean;
  onLeave: () => void;
}) {
  const handlers = useMemo(() => ({ dragstart: onLeave }), [onLeave]);
  const map = useMapEvents(handlers);
  const { lat, lng } = car;
  useEffect(() => {
    // Whoever zooms keeps that. The next position comes in about a second.
    if (isFollowing) map.panTo([lat, lng], { animate: true, duration: 0.8 });
  }, [map, lat, lng, isFollowing]);
  return null;
}

type RouteMapProps = {
  track: Track;
  /** Where the car is while it drives. Without it the map shows the whole way. */
  car?: Car | null;
  /** How far along the way it is, in metres. */
  passed?: number;
  isFollowing?: boolean;
  /** Somebody moved the map by hand. */
  onLeave?: () => void;
};

const NOTHING = () => {};

/** The way on a map, from above. */
export default function RouteMap({
  track,
  car,
  passed = 0,
  isFollowing = true,
  onLeave = NOTHING,
}: RouteMapProps) {
  const { t } = useTranslation("route");
  const { points, metres } = track;
  const isDriving = car !== undefined;

  const [behind, ahead] = useMemo(() => {
    if (!passed) return [[], points];
    const { lat, lng } = placeOn(track, passed);
    const here: [number, number] = [lat, lng];
    const next = metres.findIndex((value) => value > passed);
    if (next < 0) return [points, []];
    return [
      [...points.slice(0, next), here],
      [here, ...points.slice(next)],
    ];
  }, [metres, passed, points, track]);

  // A new icon is a new element, and a phone that lies still wobbles by a few degrees.
  const heading = car?.heading == null ? null : Math.round(car.heading / 5) * 5;
  const icon = useMemo(() => carIcon(heading), [heading]);
  const first = points[0] ?? [0, 0];
  const last = points[points.length - 1] ?? first;

  return (
    <Box
      role="region"
      aria-label={t("map")}
      sx={{
        // Keeps the map's own layers under whatever lies on top of it.
        position: "relative",
        zIndex: 0,
        height: "100%",
        width: "100%",
        "& .leaflet-container": { height: "100%", width: "100%" },
      }}
    >
      <MapContainer
        center={car ?? first}
        zoom={isDriving ? CLOSE : 12}
        zoomControl={!isDriving}
        scrollWheelZoom={isDriving}
      >
        <BaseTiles />
        <KeepSize />
        {isDriving ? null : <ShowAll points={points} />}
        {car ? <Follow car={car} isFollowing={isFollowing} onLeave={onLeave} /> : null}
        {behind.length ? (
          <Polyline
            positions={behind}
            interactive={false}
            pathOptions={{ color: BEHIND_COLOR, weight: 7, opacity: 0.7 }}
          />
        ) : null}
        <Polyline
          positions={ahead}
          interactive={false}
          pathOptions={{ color: UI.brand, weight: isDriving ? 9 : 5 }}
        />
        {isDriving ? null : <Marker position={first} icon={START} keyboard={false} interactive={false} />}
        <Marker position={last} icon={DESTINATION} keyboard={false} interactive={false} />
        {car ? (
          <Marker position={car} icon={icon} keyboard={false} interactive={false} zIndexOffset={1000} />
        ) : null}
      </MapContainer>
    </Box>
  );
}
