import { Box, Stack, Typography } from "@mui/material";
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from "react";
import { useTranslation } from "react-i18next";
import {
  CircleMarker,
  LayerGroup,
  MapContainer,
  Marker,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import { canvas, divIcon } from "leaflet";
import type {
  DivIcon,
  FitBoundsOptions,
  LatLngBoundsExpression,
  Map as LeafletMap,
} from "leaflet";
import Supercluster from "supercluster";
import BaseTiles from "./BaseTiles";
import LegendRow from "./LegendRow";
import type { Station as StationModel } from "../../models/model";
import type { MapView, StationBounds } from "../../pages/MainPage/types";
import { UI } from "../../theme/theme";
import {
  CHARGING_COLOR,
  LEGEND,
  USER_COLOR,
  markerColor,
} from "../../utils/map";
import { haversineKm, statusLabel } from "../../utils/distance";
import {
  DATA_LICENCE,
  isReal,
  OPEN_CHARGE_MAP,
  type StationKind,
} from "../../utils/stations";
import { isUnreliable } from "../../utils/trust";
import "leaflet/dist/leaflet.css";

// Use Leaflet's canvas renderer in real browsers (one <canvas> instead of an SVG
// node per marker). jsdom has no 2D canvas context, so fall back to SVG in tests.
const PREFER_CANVAS = (() => {
  try {
    return (
      typeof document !== "undefined" &&
      !!document.createElement("canvas").getContext("2d")
    );
  } catch {
    return false;
  }
})();

// Station as consumed by the map: the model plus an optional distance/charging flag.
type MapStation = StationModel & {
  distanceKm?: number | null;
  isChargingHere?: boolean;
};

const NO_STATIONS: MapStation[] = [];

// Closest the map goes on its own. Fitting a single station would otherwise zoom
// all the way in, to a view with no streets anyone recognises.
const MAX_FIT_ZOOM = 15;
const USER_ZOOM = 13;

// A 7px dot is far smaller than a fingertip. This widens what counts as a hit
// without making the dots themselves bigger.
const TAP_TOLERANCE_PX = 8;

// However low the screen is, this much of the map stays clear. Leaflet cannot fit
// anything into less than nothing, and used to end up somewhere without any stations.
const MIN_CLEAR_PX = 80;

// The search bar of a phone with the filters below it. Something else can come under that.
const SEARCH_BAR_PX = 100;

type MapLayout = Pick<MapCanvasProps, "compact" | "sideways" | "topInset">;

/**
 * Space the floating controls take from the map, so that what it moves to is not hidden
 * underneath them. A phone has the search bar on top and the station card at the bottom,
 * or on the right half when it is on its side. The wide layout has the hint on top and
 * the legend on the right.
 */
function clearOfControls(
  map: LeafletMap,
  { compact, sideways, topInset }: MapLayout,
  withCard = false
): FitBoundsOptions {
  const { x, y } = map.getSize();
  const bar = Math.max(SEARCH_BAR_PX, topInset ?? 0) + 28;
  const [left, top, right, bottom] = sideways
    ? [36, bar, x / 2 + 36, 24]
    : compact
      ? [36, bar, 36, withCard ? 330 : 150]
      : withCard
        ? [60, 60, 60, 260]
        : [70, 70, 160, 50];
  const shrink = Math.min(1, Math.max(0, y - MIN_CLEAR_PX) / (top + bottom));
  return {
    paddingTopLeft: [left, top * shrink],
    paddingBottomRight: [right, bottom * shrink],
  };
}

// Reads the current map view: zoom, bbox (for supercluster), center and an
// approximate radius (km) covering the viewport — used for viewport-driven fetch.
function readMapView(map: LeafletMap) {
  const zoom = map.getZoom();
  const b = map.getBounds();
  const center = map.getCenter();
  const west = b.getWest();
  const south = b.getSouth();
  const east = b.getEast();
  const north = b.getNorth();
  const radiusKm = haversineKm(
    { lat: center.lat, lng: center.lng },
    { lat: north, lng: east }
  );
  return {
    zoom,
    bbox: [west, south, east, north] as [number, number, number, number],
    center: { lat: center.lat, lng: center.lng },
    radiusKm,
  };
}

/**
 * The zoom and visible area, kept in step with the map.
 *
 * Subscribing through React closes a gap: the map can be fitted to a new city
 * before any listener exists, and then nothing said the visible area had changed.
 * The markers stayed missing until someone dragged. React reads the area once more
 * after subscribing, so that move is not lost.
 */
function useVisibleArea(map: LeafletMap) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      map.on("moveend zoomend resize", onChange);
      return () => {
        map.off("moveend zoomend resize", onChange);
      };
    },
    [map]
  );
  // A string, because React compares snapshots by identity.
  const key = useSyncExternalStore(subscribe, () => {
    const { zoom, bbox } = readMapView(map);
    return [zoom, ...bbox].join("|");
  });
  return useMemo(() => {
    const [zoom, west, south, east, north] = key.split("|").map(Number);
    return {
      zoom,
      bbox: [west, south, east, north] as [number, number, number, number],
    };
  }, [key]);
}

// Fits the map to the station bounds ONCE (on first valid bounds). After that the
// view is user-controlled, so viewport-driven refetching can't fight auto-fitting.
// The page can ask for one more fit by changing `token`.
type FitBoundsProps = MapLayout & {
  /** Fit again when this changes. Null leaves the map where it is. */
  token: number | null;
  bounds: StationBounds | null | undefined;
  // Whether `bounds` describes real stations. boundsFromStations falls back to a
  // FINITE default box (around Jakarta) when given an empty list, so finiteness
  // alone cannot tell "we have data" from "we have nothing yet".
  hasStations: boolean;
};

function FitBounds({
  bounds,
  hasStations,
  token,
  compact,
  sideways,
  topInset,
}: FitBoundsProps) {
  const map = useMap();
  const fittedTokenRef = useRef<number | null>(null);

  useEffect(() => {
    if (token === null || fittedTokenRef.current === token) return;
    // Without this, the very first render — stations still empty — fitted the map
    // to the fallback box and latched the one-shot ref, so the map never moved to
    // the user's actual results. Users outside that box saw a permanently empty
    // map while the sidebar listed the correct stations.
    if (!hasStations) return;
    if (
      !bounds ||
      !Number.isFinite(bounds.minLat) ||
      !Number.isFinite(bounds.minLng) ||
      !Number.isFinite(bounds.maxLat) ||
      !Number.isFinite(bounds.maxLng)
    )
      return;
    map.fitBounds(
      [
        [bounds.minLat, bounds.minLng],
        [bounds.maxLat, bounds.maxLng],
      ],
      {
        ...clearOfControls(map, { compact, sideways, topInset }),
        maxZoom: MAX_FIT_ZOOM,
      }
    );
    fittedTokenRef.current = token;
  }, [map, bounds, hasStations, token, compact, sideways, topInset]);

  return null;
}

type FocusUserProps = {
  token: number;
  userLoc: { lat: number; lng: number } | null | undefined;
};

// Brings the person into view each time `token` changes, unless it is zero. The
// location button used to update the data around them while the map itself stayed
// where it was.
function FocusUser({ token, userLoc }: FocusUserProps) {
  const map = useMap();
  const handledTokenRef = useRef(0);

  useEffect(() => {
    if (!userLoc || !token || handledTokenRef.current === token) return;
    handledTokenRef.current = token;
    map.setView(
      [userLoc.lat, userLoc.lng],
      Math.max(map.getZoom(), USER_ZOOM),
      { animate: false }
    );
  }, [map, token, userLoc]);

  return null;
}

type FocusStationProps = MapLayout & {
  selectedId: string | null;
  stations: MapStation[];
  /** A station that is on screen already: its marker was tapped, or it came with
   *  the area the map opened on. */
  onScreenIdRef: RefObject<string | null>;
  zoom?: number;
};

function FocusStation({
  selectedId,
  stations,
  onScreenIdRef,
  compact,
  sideways,
  topInset,
  zoom = 15,
}: FocusStationProps) {
  const map = useMap();
  const lastIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!selectedId) {
      lastIdRef.current = null;
      return;
    }
    if (lastIdRef.current === selectedId) return;
    const station = stations.find((s) => s.id === selectedId);
    if (!station) return;
    if (!Number.isFinite(station.lat) || !Number.isFinite(station.lng)) return;
    lastIdRef.current = selectedId;

    // Keep the zoom for a station that is on screen already: jumping to street level
    // threw away the neighbours the person was comparing it with.
    const target = { lat: station.lat, lng: station.lng };
    if (onScreenIdRef.current !== selectedId) {
      map.setView(target, Math.max(map.getZoom(), zoom), { animate: false });
    }
    onScreenIdRef.current = null;
    // Then slide it out from under the card that is about to open.
    map.panInside(
      target,
      clearOfControls(map, { compact, sideways, topInset }, true)
    );
  }, [
    map,
    selectedId,
    stations,
    onScreenIdRef,
    compact,
    sideways,
    topInset,
    zoom,
  ]);

  return null;
}

// Renders the (2-3) layered CircleMarkers for a single station.
type StationMarkersProps = {
  station: MapStation;
  isActive: boolean;
  onSelect?: (id: string) => void;
};

function StationMarkers({ station, isActive, onSelect }: StationMarkersProps) {
  const { t } = useTranslation("mainPage");
  const s = station;
  const isCharging = Boolean(s.isChargingHere);
  const color = markerColor(s);
  // Of most real stations nobody knows more than that they are there.
  const state = isCharging
    ? t("status.charging")
    : !isReal(s) || s.status === "OFFLINE"
      ? statusLabel(s.status)
      : isUnreliable(s)
        ? t("common:trust.broken")
        : null;
  return (
    <Fragment>
      {isCharging ? (
        <CircleMarker
          center={[s.lat, s.lng]}
          radius={isActive ? 22 : 18}
          interactive={false}
          pathOptions={{
            color: CHARGING_COLOR,
            fillColor: CHARGING_COLOR,
            fillOpacity: 0.18,
            weight: 2,
            className: "cf-charging-halo",
          }}
        />
      ) : null}
      <CircleMarker
        center={[s.lat, s.lng]}
        radius={isActive ? 20 : 14}
        interactive={false}
        pathOptions={{
          color,
          fillColor: color,
          fillOpacity: isActive ? 0.18 : 0.12,
          weight: 0,
          className: `cf-marker-halo ${isActive ? "is-active" : ""}`,
        }}
      />
      <CircleMarker
        center={[s.lat, s.lng]}
        radius={isActive ? 11 : 8}
        pathOptions={{
          color: "#ffffff",
          fillColor: color,
          fillOpacity: 0.95,
          weight: 2,
          className: `cf-marker-core ${isActive ? "is-active" : ""}`,
        }}
        eventHandlers={{
          click: () => onSelect?.(s.id),
        }}
      >
        <Tooltip direction="top" offset={[0, -6]} opacity={0.9}>
          {[s.name, state].filter(Boolean).join(" • ")}
        </Tooltip>
      </CircleMarker>
    </Fragment>
  );
}

// Cluster bubbles are HTML rather than canvas circles, because a canvas circle
// cannot hold text: the count was only in a hover tooltip, which a phone never
// shows. There are few clusters at any zoom, so this stays cheap.
const clusterIcons = new Map<number, DivIcon>();

function clusterIcon(count: number): DivIcon {
  const cached = clusterIcons.get(count);
  if (cached) return cached;
  const size = count < 10 ? 34 : count < 100 ? 42 : 52;
  const icon = divIcon({
    className: "cf-cluster",
    html: `<span aria-hidden="true">${count}</span>`,
    iconSize: [size, size],
  });
  clusterIcons.set(count, icon);
  return icon;
}

// Clusters stations with supercluster and renders cluster bubbles (low zoom) or
// individual station markers (high zoom). Also reports viewport changes (debounced)
// for viewport-driven station fetching.
type StationLayerProps = {
  stations: MapStation[];
  selectedId: string | null;
  onScreenIdRef: RefObject<string | null>;
  onSelect?: (id: string) => void;
  onViewportChange?: MapCanvasProps["onViewportChange"];
};

function StationLayer({
  stations,
  selectedId,
  onScreenIdRef,
  onSelect,
  onViewportChange,
}: StationLayerProps) {
  const { t } = useTranslation("mainPage");
  const map = useMap();
  const view = useVisibleArea(map);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The report goes out a moment after the move. By then the page may have rendered
  // again, and the handler from before would work with the filters from before.
  const reportRef = useRef(onViewportChange);
  useEffect(() => {
    reportRef.current = onViewportChange;
  }, [onViewportChange]);

  // Kept the same across renders. New handlers are only attached after a render's
  // effects have run, so a move made by one of those effects would go unnoticed.
  const mapEvents = useMemo(
    () => ({
      moveend: () => {
        const { center, radiusKm, zoom } = readMapView(map);
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => {
          reportRef.current?.(center.lat, center.lng, radiusKm, zoom);
        }, 400);
      },
    }),
    [map]
  );
  useMapEvents(mapEvents);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const index = useMemo(() => {
    const sc = new Supercluster<{ cluster: false; station: MapStation }>({
      radius: 64,
      maxZoom: 17,
    });
    sc.load(
      stations
        .filter(
          (s) => Number.isFinite(s.lat) && Number.isFinite(s.lng)
        )
        .map((s) => ({
          type: "Feature",
          properties: { cluster: false, station: s },
          geometry: { type: "Point", coordinates: [s.lng, s.lat] },
        }))
    );
    return sc;
  }, [stations]);

  const clusters = useMemo(() => {
    try {
      return index.getClusters(view.bbox, Math.round(view.zoom));
    } catch {
      return [];
    }
  }, [index, view]);

  return (
    <>
      {clusters.map((feature) => {
        const [lng, lat] = feature.geometry.coordinates;
        const props = feature.properties;

        if (props.cluster) {
          const count = props.point_count;
          const title = t("map.clusterStations", { total: count });
          return (
            <Marker
              // Leaflet only reads the title of a new marker.
              key={`cluster-${feature.id} ${title}`}
              position={[lat, lng]}
              icon={clusterIcon(count)}
              title={title}
              eventHandlers={{
                click: () => {
                  const expansionZoom = Math.min(
                    index.getClusterExpansionZoom(Number(feature.id)),
                    18
                  );
                  map.setView([lat, lng], expansionZoom, { animate: true });
                },
              }}
            />
          );
        }

        const station = props.station;
        return (
          <StationMarkers
            key={station.id}
            station={station}
            isActive={selectedId === station.id}
            onSelect={(id) => {
              onScreenIdRef.current = id;
              onSelect?.(id);
            }}
          />
        );
      })}
    </>
  );
}

type MapCanvasProps = {
  stations?: MapStation[];
  /** Which kind they are. The colours mean something else for each. */
  kind?: StationKind;
  bounds?: StationBounds | null;
  selectedId: string | null;
  onSelect?: (id: string) => void;
  userLoc?: { lat: number; lng: number } | null;
  /** Area to open on, kept from an earlier visit. Without it the map fits `bounds`. */
  initialView?: MapView | null;
  /** Change this to fit the map to `bounds` once more, or pass null to leave the
   *  map where it is. */
  fitToken?: number | null;
  /** Change this to bring `userLoc` into view. Zero leaves the map where it is. */
  focusUserToken?: number;
  /** Phone layout: other controls float over the map and explain the colours. */
  compact?: boolean;
  /** The phone layout on its side, where the station card is on the right half. */
  sideways?: boolean;
  /** Height covered at the top of a phone. The zoom buttons stay below it. */
  topInset?: number;
  /** Height covered at the bottom of the map. The credits stay above it. */
  bottomInset?: number;
  onViewportChange?: (
    lat: number,
    lng: number,
    radiusKm: number,
    zoom: number
  ) => void;
};

// Open Charge Map asks for this wherever its data is shown.
const STATION_CREDIT = `<a href="${OPEN_CHARGE_MAP}" target="_blank" rel="noreferrer">Open Charge Map</a> (<a href="${DATA_LICENCE}" target="_blank" rel="noreferrer">CC BY 4.0</a>)`;

export default function MapCanvas({
  stations = NO_STATIONS,
  kind = "sample",
  bounds,
  selectedId,
  onSelect,
  userLoc,
  initialView = null,
  fitToken = initialView ? null : 0,
  focusUserToken = 0,
  compact = false,
  sideways = false,
  topInset = 0,
  bottomInset = 0,
  onViewportChange,
}: MapCanvasProps) {
  const { t } = useTranslation("mainPage");
  // Leaflet reads these once, when it creates the map.
  const [openingView] = useState(initialView);
  const onScreenIdRef = useRef<string | null>(openingView ? selectedId : null);
  const [renderer] = useState(() =>
    PREFER_CANVAS ? canvas({ tolerance: TAP_TOLERANCE_PX }) : undefined
  );
  const mapBounds = useMemo<LatLngBoundsExpression>(() => {
    if (
      !bounds ||
      !Number.isFinite(bounds.minLat) ||
      !Number.isFinite(bounds.minLng) ||
      !Number.isFinite(bounds.maxLat) ||
      !Number.isFinite(bounds.maxLng)
    ) {
      return [
        [0, 0],
        [0, 0],
      ];
    }
    return [
      [bounds.minLat, bounds.minLng],
      [bounds.maxLat, bounds.maxLng],
    ];
  }, [bounds]);

  return (
    <Box
      sx={{
        position: "absolute",
        inset: 0,
        // Leaflet stacks its panes and controls with z-index 400-1000. Keeping them
        // in their own context means nothing outside the map has to outbid them.
        zIndex: 0,
        overflow: "hidden",
        border: `1px solid ${UI.border2}`,
        borderRadius: 0,
        "& .leaflet-container": {
          height: "100%",
          width: "100%",
          fontFamily: "inherit",
        },
        ...(compact
          ? { "& .leaflet-top": { top: Math.max(SEARCH_BAR_PX, topInset) } }
          : null),
        "& .leaflet-bottom": { bottom: bottomInset },
        ...(sideways ? { "& .leaflet-right": { right: "50%" } } : null),
        "& .cf-cluster": {
          display: "grid",
          placeItems: "center",
          borderRadius: 999,
          border: "2px solid #ffffff",
          backgroundColor: UI.brand,
          color: "#ffffff",
          fontSize: 14,
          fontWeight: 800,
          boxShadow: "0 6px 16px rgba(10,10,16,0.22)",
          "&:focus-visible": {
            outline: "3px solid rgba(124,92,255,0.5)",
            outlineOffset: 2,
          },
        },
        "& .cf-marker-core, & .cf-user-core": {
          filter: "drop-shadow(0 6px 12px rgba(10,10,16,0.25))",
          transformBox: "fill-box",
          transformOrigin: "center",
          transition: "transform 140ms ease",
        },
        "& .cf-marker-core.is-active": {
          transform: "scale(1.08)",
        },
        "& .cf-marker-halo.is-active": {
          transformBox: "fill-box",
          transformOrigin: "center",
          animation: "cf-pulse 1.6s ease-out infinite",
        },
        "& .cf-user-halo": {
          transformBox: "fill-box",
          transformOrigin: "center",
          animation: "cf-user-pulse 2s ease-out infinite",
        },
        "& .cf-charging-halo": {
          transformBox: "fill-box",
          transformOrigin: "center",
          animation: "cf-charging-pulse 1.4s ease-out infinite",
        },
        "@keyframes cf-pulse": {
          "0%": { transform: "scale(1)", opacity: 0.7 },
          "70%": { transform: "scale(1.25)", opacity: 0.2 },
          "100%": { transform: "scale(1.32)", opacity: 0 },
        },
        "@keyframes cf-user-pulse": {
          "0%": { transform: "scale(1)", opacity: 0.6 },
          "70%": { transform: "scale(1.35)", opacity: 0.18 },
          "100%": { transform: "scale(1.45)", opacity: 0 },
        },
        "@keyframes cf-charging-pulse": {
          "0%": { transform: "scale(1)", opacity: 0.7 },
          "70%": { transform: "scale(1.4)", opacity: 0.2 },
          "100%": { transform: "scale(1.55)", opacity: 0 },
        },
      }}
    >
      {/* preferCanvas renders markers on a single <canvas> instead of one SVG node
          each — essential when many stations are visible. */}
      <MapContainer
        {...(openingView
          ? {
              center: [openingView.lat, openingView.lng] as [number, number],
              zoom: openingView.zoom,
            }
          : { bounds: mapBounds })}
        preferCanvas={PREFER_CANVAS}
        renderer={renderer}
      >
        <BaseTiles />
        {kind === "real" ? (
          <LayerGroup
            attribution={`${t("common:stationCredit.label")}: ${STATION_CREDIT}, ${t("common:stationCredit.adapted")}`}
          />
        ) : null}
        <FitBounds
          bounds={bounds}
          hasStations={stations.length > 0}
          token={fitToken}
          compact={compact}
          sideways={sideways}
          topInset={topInset}
        />
        <FocusUser token={focusUserToken} userLoc={userLoc} />
        <FocusStation
          selectedId={selectedId}
          stations={stations}
          onScreenIdRef={onScreenIdRef}
          compact={compact}
          sideways={sideways}
          topInset={topInset}
        />

        <StationLayer
          stations={stations}
          selectedId={selectedId}
          onScreenIdRef={onScreenIdRef}
          onSelect={onSelect}
          onViewportChange={onViewportChange}
        />

        {/* Taps go through it, to a station that somebody is standing at. */}
        {userLoc && (
          <>
            <CircleMarker
              center={[userLoc.lat, userLoc.lng]}
              radius={16}
              interactive={false}
              pathOptions={{
                color: USER_COLOR,
                opacity: 0.5,
                fillColor: USER_COLOR,
                fillOpacity: 0.12,
                weight: 2,
                className: "cf-user-halo",
              }}
            />
            <CircleMarker
              center={[userLoc.lat, userLoc.lng]}
              radius={7}
              interactive={false}
              pathOptions={{
                color: "#ffffff",
                fillColor: USER_COLOR,
                fillOpacity: 1,
                weight: 2,
                className: "cf-user-core",
              }}
            />
          </>
        )}
      </MapContainer>

      {/* On a phone the coloured filter chips above the map are the legend, and the
          bar below it says what to do next. Both would only cover the map here. */}
      {compact ? null : (
        <>
          <Box
            sx={{
              position: "absolute",
              right: 12,
              top: 12,
              zIndex: 1000,
              px: 1.5,
              py: 1.25,
              borderRadius: 3,
              border: `1px solid ${UI.border}`,
              backgroundColor: "rgba(255,255,255,0.88)",
              backdropFilter: "blur(10px)",
              boxShadow: "0 10px 24px rgba(10,10,16,0.08)",
            }}
          >
            <Stack spacing={0.75}>
              {LEGEND[kind].map(({ label, color }) => (
                <LegendRow key={label} label={t(label)} color={color} />
              ))}
              <LegendRow label={t("map.legend.you")} color={USER_COLOR} />
            </Stack>
          </Box>

          {!selectedId && (
            <Box
              sx={{
                position: "absolute",
                top: 12,
                left: 12,
                right: 12,
                zIndex: 1000,
                display: "flex",
                justifyContent: "center",
                pointerEvents: "none",
              }}
            >
              <Box
                sx={{
                  px: 1.5,
                  py: 0.75,
                  borderRadius: 999,
                  border: `1px solid ${UI.border}`,
                  backgroundColor: "rgba(255,255,255,0.86)",
                  backdropFilter: "blur(10px)",
                  boxShadow: "0 10px 24px rgba(10,10,16,0.06)",
                }}
              >
                <Typography
                  variant="caption"
                  sx={{ color: UI.text2, fontWeight: 650 }}
                >
                  {t("map.hint")}
                </Typography>
              </Box>
            </Box>
          )}
        </>
      )}
    </Box>
  );
}
