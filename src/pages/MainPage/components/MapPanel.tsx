import { Box, CircularProgress, IconButton } from "@mui/material";
import MyLocationIcon from "@mui/icons-material/MyLocation";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import MapCanvas from "../../../components/Map/MapCanvas";
import { useElementHeight } from "../../../hooks/useElementHeight";
import type { StationKind } from "../../../utils/stations";
import { UI } from "../../../theme/theme";
import type { MapView, StationBounds, StationWithDistance } from "../types";
import SelectedStationCard from "./SelectedStationCard";

// ============================================================================
// TYPES
// ============================================================================

/** Station data contains the list of stations and selection state */
export interface MapPanelStationData {
  stations: StationWithDistance[];
  bounds: StationBounds;
  selectedId: string | null;
  selectedStation: StationWithDistance | null;
  onSelectStation: (id: string) => void;
  onClearSelection: () => void;
}

/** Map actions are user interactions with the map UI */
export interface MapPanelActions {
  onViewDetails: (stationId: string) => void;
  onOpenMaps: (station: StationWithDistance) => void;
}

/** View state contains UI state and location services */
export interface MapPanelViewState {
  /** Which stations the map shows. */
  kind: StationKind;
  isMdUp: boolean;
  /** A phone on its side: the search bar goes on the left half, the card on the right. */
  isSideways?: boolean;
  onRequestLocation: () => void;
  locationLoading: boolean;
  userLoc: { lat: number; lng: number } | null;
  /** Area to open on. Null lets the page pick one. */
  initialView: MapView | null;
  /** See MapCanvas: changing these moves the map. */
  fitToken: number | null;
  focusUserToken: number;
  /** Fired when the person touches the map, before anything has moved. */
  onInteract: () => void;
  /** Fired (debounced) whenever the map has moved, whoever moved it. */
  onViewportChange: (
    lat: number,
    lng: number,
    radiusKm: number,
    zoom: number
  ) => void;
}

/** All props for the MapPanel component, grouped by domain. */
export interface MapPanelProps {
  stationData: MapPanelStationData;
  mapActions: MapPanelActions;
  viewState: MapPanelViewState;
  /** Floats over the top of the map. */
  search?: ReactNode;
  /** Sits at the bottom of the map until a station is selected. */
  summary?: ReactNode;
}

// ============================================================================
// HELPER COMPONENTS
// ============================================================================

const EDGE = 12;
const CREDIT_LINE_PX = 17;

/** Floating button to request the user's current location */
function LocationButton({
  isLoading,
  creditLines,
  onRequest,
}: {
  isLoading: boolean;
  /** The map credits run along the bottom edge, and have to be readable. */
  creditLines: number;
  onRequest: () => void;
}) {
  const { t } = useTranslation("mainPage");
  return (
    <IconButton
      onClick={onRequest}
      disabled={isLoading}
      aria-label={t("map.useMyLocation")}
      sx={{
        width: 44,
        height: 44,
        // The gap below it already has room for a part of them.
        mb: `${creditLines * CREDIT_LINE_PX - 7}px`,
        border: `1px solid ${UI.border2}`,
        borderRadius: 3,
        backgroundColor: UI.surface,
        color: UI.text,
        boxShadow: UI.shadow,
        "&:hover, &.Mui-disabled": { backgroundColor: UI.surface },
      }}
    >
      {isLoading ? <CircularProgress size={18} /> : <MyLocationIcon />}
    </IconButton>
  );
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================

/**
 * MapPanel - The map with everything that floats over it: search on a phone, the
 * location button, and the selected station or a summary at the bottom.
 */
export default function MapPanel({
  stationData,
  mapActions,
  viewState,
  search,
  summary,
}: MapPanelProps) {
  const {
    stations,
    bounds,
    selectedId,
    selectedStation,
    onSelectStation,
    onClearSelection,
  } = stationData;
  const { onViewDetails, onOpenMaps } = mapActions;
  const {
    kind,
    isMdUp,
    isSideways = false,
    onRequestLocation,
    locationLoading,
    userLoc,
    initialView,
    fitToken,
    focusUserToken,
    onInteract,
    onViewportChange,
  } = viewState;
  const [searchRef, searchHeight] = useElementHeight();
  const [bottomRef, bottomHeight] = useElementHeight();

  const bottom = selectedStation ? (
    <SelectedStationCard
      station={selectedStation}
      onViewDetails={() => onViewDetails(selectedStation.id)}
      onOpenMaps={() => onOpenMaps(selectedStation)}
      onClose={onClearSelection}
    />
  ) : (
    summary
  );

  return (
    <Box sx={{ position: "relative" }}>
      <Box
        onPointerDownCapture={onInteract}
        onWheelCapture={onInteract}
        onKeyDownCapture={onInteract}
        sx={{ position: "absolute", inset: 0 }}
      >
        <MapCanvas
          kind={kind}
          stations={stations}
          bounds={bounds}
          selectedId={selectedId}
          onSelect={onSelectStation}
          userLoc={userLoc}
          initialView={initialView}
          fitToken={fitToken}
          focusUserToken={focusUserToken}
          compact={!isMdUp}
          sideways={isSideways}
          topInset={searchHeight}
          // Keeps the map credits above the bar on a phone, where it spans the width.
          bottomInset={!isMdUp && !isSideways && bottom ? bottomHeight + EDGE : 0}
          onViewportChange={onViewportChange}
        />
      </Box>

      {search ? (
        <Box
          ref={searchRef}
          sx={{
            position: "absolute",
            top: EDGE,
            left: EDGE,
            right: isSideways ? `calc(50% + ${EDGE / 2}px)` : EDGE,
            zIndex: 1,
          }}
        >
          {search}
        </Box>
      ) : null}

      <Box
        sx={{
          position: "absolute",
          left: EDGE,
          right: EDGE,
          bottom: EDGE,
          top: isSideways ? EDGE : "auto",
          zIndex: 1,
          display: "flex",
          flexDirection: isMdUp ? "row-reverse" : isSideways ? "row" : "column",
          alignItems: "flex-end",
          justifyContent: isSideways ? "flex-end" : "space-between",
          gap: 1.5,
          // The gaps between the controls still belong to the map.
          pointerEvents: "none",
          "& > *": { pointerEvents: "auto" },
        }}
      >
        <LocationButton
          isLoading={locationLoading}
          // With whose data the stations are, they do not fit on one line of a phone.
          creditLines={kind === "real" && !isMdUp ? 2 : 1}
          onRequest={onRequestLocation}
        />
        {bottom ? (
          <Box
            ref={bottomRef}
            sx={{
              width: isMdUp
                ? "min(420px, 100%)"
                : isSideways
                  ? `calc(50% - ${EDGE / 2}px)`
                  : "100%",
              ...(isSideways && {
                maxHeight: "100%",
                overflowY: "auto",
                borderRadius: 4,
              }),
            }}
          >
            {bottom}
          </Box>
        ) : null}
      </Box>
    </Box>
  );
}
