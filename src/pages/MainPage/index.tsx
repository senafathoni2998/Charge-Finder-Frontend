import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Box, Button, Snackbar, Stack, useMediaQuery } from "@mui/material";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { fetchStationById, fetchStations } from "../../api/stations";
import { UI } from "../../theme/theme";
import { useAppSelector } from "../../app/hooks";
import {
  boundsFromStations,
  filterStations,
  haversineKm,
} from "../../utils/distance";
import { useGeoLocation } from "../../hooks/geolocation-hook";
import { useCars } from "../../hooks/useCars";
import { useDetour } from "../../hooks/useDetour";
import { useOnlineStatus } from "../../hooks/useOnlineStatus";
import {
  loadNearbyStations,
  saveNearbyStations,
} from "../../utils/nearbyStationsCache";
import { OfflineBanner } from "../../components";
import type { ConnectorType } from "../../models/model";
import type {
  FilterControlsProps,
  MapView,
  Station,
  StationsState,
  StationWithDistance,
} from "./types";
import { hasSeenDemoHint, markDemoHintSeen } from "./mainPageStorage";
import { lowBatteryPercent } from "./reach";
import { buildMapsUrl, isDemoStation, pointsToFrame } from "./utils";
import { DRAWER_WIDTH, MAX_RADIUS_KM } from "./constants";
import { useMainPageSearchState } from "./useSearchState";
import FilterControls from "./components/FilterControls";
import FiltersPanel from "./components/FiltersPanel";
import LowBatteryDialog from "./components/LowBatteryDialog";
import LowBatteryEntry from "./components/LowBatteryEntry";
import MapPanel from "./components/MapPanel";
import NearbySummary from "./components/NearbySummary";
import PhoneSearchBar from "./components/PhoneSearchBar";
import PhoneSheet from "./components/PhoneSheet";
import StationsList from "./components/StationsList";

const CHARGING_STATION_REFRESH_MS = 60000;
// How soon to look again after the server did not answer.
const STATIONS_RETRY_MS = 30_000;

// Above the summary bar on a phone, so a notice never covers the results.
const NOTICE_SX = { bottom: { xs: 112, md: 24 } };

type LatLng = { lat: number; lng: number };

// Where to look until the person's location is known, or if they don't share it.
const DEFAULT_CENTER: LatLng = { lat: -6.2, lng: 106.8167 };

export default function MainPage() {
  const navigate = useNavigate();
  const detour = useDetour();
  const { t } = useTranslation("mainPage");

  // Filters, the query and the selected station live in the URL. They used to be
  // component state, so navigating to a station and back threw all of it away —
  // and comparing options against each other is the core loop of this product.
  // It also makes a search linkable and shareable.
  const [search, updateSearch] = useMainPageSearchState();
  const { q, status, radiusKm, selectedId, view, matchCar } = search;
  const [stations, setStations] = useState<Station[]>([]);
  // Load status for the station list. Without these, an empty `stations` meant
  // "your filters matched nothing" whether the first request was still in flight,
  // had failed, or had genuinely returned nothing.
  const [stationsLoading, setStationsLoading] = useState(true);
  const [stationsError, setStationsError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  // Counts finished loads, so the map can be framed again once new stations are in.
  const [loadCount, setLoadCount] = useState(0);
  const [showDemoHint, setShowDemoHint] = useState(false);
  // Offline UX: whether the shown stations came from the last-known cache, and
  // when that snapshot was saved (drives the OfflineBanner's "saved N min ago").
  const [usingCachedData, setUsingCachedData] = useState(false);
  const [cachedSavedAt, setCachedSavedAt] = useState<number | null>(null);
  const isOnline = useOnlineStatus();

  const [openSheet, setOpenSheet] = useState<"filters" | "stations" | null>(
    null,
  );
  // Set once the person asks for their location, so that a failure is only reported
  // to someone who is waiting for it.
  const [locationRequested, setLocationRequested] = useState(false);

  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const { cars, activeCar, setActive } = useCars();
  const [carError, setCarError] = useState<string | null>(null);
  const [lowBatteryOpen, setLowBatteryOpen] = useState(false);

  // SSR-safe: prevents MUI from touching matchMedia during non-browser rendering.
  const isMdUp = useMediaQuery("(min-width:900px)", {
    noSsr: true,
    defaultMatches: true,
  });
  // A phone on its side: too low for a search bar, a map and a station card in a column.
  const isSideways = useMediaQuery(
    "(min-width:600px) and (max-width:899.95px) and (max-height:480px)",
    { noSsr: true },
  );

  const geo = useGeoLocation();
  const { request: locate } = geo;
  // The area being searched, once the person has chosen one by moving the map or
  // picking a station. Until then it is null and the page follows their location.
  // From then on nothing but the person moves the map.
  const [area, setArea] = useState<LatLng | null>(
    () => view && { lat: view.lat, lng: view.lng },
  );
  const center = area ?? geo.loc ?? DEFAULT_CENTER;
  // Where the map is now, including moves the page made itself.
  const currentViewRef = useRef<MapView | null>(view);

  useEffect(() => {
    locate();
  }, [locate]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const loadStations = async () => {
      setStationsLoading(true);
      setStationsError(null);
      const result = await fetchStations({
        signal: controller.signal,
        lat: center.lat,
        lng: center.lng,
        radiusKm,
      });
      // Aborted requests (deps changed / unmount) leave `active` false; bail so a
      // cancelled fetch never wipes or overwrites what a newer fetch is loading.
      if (!active) return;

      if (result.ok) {
        setStations(result.stations);
        setStationsLoading(false);
        setLoadCount((count) => count + 1);
        const { savedAt = null } = result;
        setUsingCachedData(savedAt !== null);
        setCachedSavedAt(savedAt);
        if (savedAt !== null) return;

        // Fresh from the network — persist as the offline "last-known" snapshot
        // (no-ops on an empty list, so a barren area can't clobber good data).
        saveNearbyStations(center, radiusKm, result.stations);
        // First-time UX: if the backend seeded demo stations near a user with
        // nothing nearby, tell them once so (Demo) markers aren't mistaken for real.
        if (result.stations.some(isDemoStation) && !hasSeenDemoHint()) {
          markDemoHintSeen();
          setShowDemoHint(true);
        }
        return;
      }

      // The request failed (offline / server unreachable). Fall back to the last
      // stations we saved so the map isn't left empty.
      const snapshot = loadNearbyStations();
      setStationsLoading(false);
      if (snapshot && snapshot.stations.length > 0) {
        // A usable cache is not an error state — show the data and let the
        // OfflineBanner explain how old it is.
        setStations(snapshot.stations);
        setLoadCount((count) => count + 1);
        setUsingCachedData(true);
        setCachedSavedAt(snapshot.savedAt);
      } else {
        setStations([]);
        setUsingCachedData(false);
        setCachedSavedAt(null);
        setStationsError(result.error ?? "unknown");
      }
    };

    loadStations();
    return () => {
      active = false;
      controller.abort();
    };
  }, [center, radiusKm, isOnline, reloadToken]);

  // The browser is online, so it is the server that did not answer. It may do so again
  // any moment.
  useEffect(() => {
    if (!usingCachedData || !isOnline) return;
    const timer = setTimeout(
      () => setReloadToken((token) => token + 1),
      STATIONS_RETRY_MS,
    );
    return () => clearTimeout(timer);
  }, [usingCachedData, isOnline, loadCount]);

  // On for anyone with a car until they switch it off. Worked out here rather than
  // copied into the other filters, where it used to stay behind after switching off.
  const useCarFilter =
    Boolean(activeCar?.connectorTypes.length) && (matchCar ?? true);
  const connectorSet = useMemo(
    () =>
      useCarFilter && activeCar
        ? new Set(activeCar.connectorTypes)
        : search.connectorSet,
    [useCarFilter, activeCar, search.connectorSet],
  );
  const minKW = useCarFilter && activeCar ? activeCar.minKW || 0 : search.minKW;

  const filtered = useMemo<StationWithDistance[]>(
    () =>
      filterStations(
        stations,
        { q, status, connectorSet, minKW, radiusKm },
        center,
        geo.loc,
      ),
    [stations, q, status, connectorSet, minKW, radiusKm, center, geo.loc],
  );

  const selectedStation = useMemo(
    () => filtered.find((station) => station.id === selectedId) || null,
    [filtered, selectedId],
  );

  // The page places the map only while it follows the person and they are not
  // looking at a station.
  const pageMovesMap = area === null && !selectedStation;
  const bounds = useMemo(
    () => boundsFromStations(pointsToFrame(filtered, geo.loc)),
    [filtered, geo.loc],
  );
  const activeChargingStationId = useMemo(
    () => stations.find((station) => station.isChargingHere)?.id ?? null,
    [stations],
  );

  useEffect(() => {
    if (!activeChargingStationId) return;
    let active = true;
    let controller: AbortController | null = null;
    let isLoading = false;

    const refreshChargingStation = async () => {
      if (isLoading) return;
      isLoading = true;
      const nextController = new AbortController();
      controller = nextController;
      const result = await fetchStationById(activeChargingStationId, {
        signal: nextController.signal,
      });
      if (!active) return;
      if (result.ok && result.station) {
        setStations((prev) =>
          prev.map((station) =>
            station.id === result.station?.id ? result.station : station,
          ),
        );
      }
      isLoading = false;
    };

    refreshChargingStation();
    const intervalId = window.setInterval(
      refreshChargingStation,
      CHARGING_STATION_REFRESH_MS,
    );
    return () => {
      active = false;
      controller?.abort();
      window.clearInterval(intervalId);
    };
  }, [activeChargingStationId]);

  const handleSelectStation = (id: string) => {
    setArea((current) => current ?? center);
    // The view goes along so that coming back from the station shows the same map.
    updateSearch({ selectedId: id, view: currentViewRef.current });
    setOpenSheet(null);
  };

  const handleSelectCar = async (carId: string) =>
    setCarError(await setActive(carId));

  const handleToggleConnector = (connector: ConnectorType) => {
    const next = new Set(search.connectorSet);
    if (next.has(connector)) next.delete(connector);
    else next.add(connector);
    updateSearch({ connectorSet: next });
  };

  // Re-runs the station fetch without re-prompting for geolocation, which
  // `geo.request()` would do.
  const handleRetryStations = () => setReloadToken((token) => token + 1);

  // Resets only the filters that can hide every station. Radius is left alone —
  // it drives what is fetched, not just what is shown.
  const handleClearFilters = () =>
    updateSearch({
      q: "",
      status: "",
      connectorSet: new Set(),
      minKW: 0,
      ...(useCarFilter && { matchCar: false }),
    });

  const handleRequestLocation = async () => {
    setLocationRequested(true);
    const found = locate();
    // To where they were last, which may be off by a little. Without that the map stays
    // as it is until they are found, because they may never be.
    if (geo.loc || (await found)) {
      setArea(null);
      updateSearch({ view: null, selectedId: null });
    }
  };

  // Touching the map takes it over from the page.
  const handleInteract = () => setArea((current) => current ?? center);

  const handleViewportChange = useCallback(
    (lat: number, lng: number, _radiusKm: number, zoom: number) => {
      currentViewRef.current = { lat, lng, zoom };
      // Only an area the person chose is worth coming back to.
      if (area === null) return;
      updateSearch({ view: currentViewRef.current });
      // Search again once the map has moved well away from the last search.
      if (haversineKm(area, { lat, lng }) > Math.max(2, radiusKm * 0.4)) {
        setArea({ lat, lng });
      }
    },
    [area, radiusKm, updateSearch],
  );

  const openGoogleMaps = (station: StationWithDistance) => {
    if (typeof window === "undefined") return;
    const url = buildMapsUrl(station.lat, station.lng);
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const batteryPercent = lowBatteryPercent(activeCar);
  const handleLowBattery = () => {
    setLowBatteryOpen(true);
    // They may have driven on since the page opened.
    void locate();
  };
  const lowBatteryEntry = (
    <LowBatteryEntry percent={batteryPercent} onOpen={handleLowBattery} />
  );

  const filters: FilterControlsProps = {
    filterValues: {
      query: q,
      status,
      connectorSet,
      minKW,
      radiusKm,
      useCarFilter,
    },
    filterActions: {
      onQueryChange: (next) => updateSearch({ q: next }),
      onStatusChange: (next) => updateSearch({ status: next }),
      onToggleConnector: handleToggleConnector,
      onMinKWChange: (next) => updateSearch({ minKW: next }),
      onRadiusKmChange: (next) => updateSearch({ radiusKm: next }),
      onToggleUseCarFilter: (next) => updateSearch({ matchCar: next }),
    },
    authState: {
      isAuthenticated,
      onLogin: () => detour("/login"),
      onAddCar: () => detour("/profile/cars/new"),
    },
    carState: {
      activeCarId: activeCar?.id ?? null,
      activeCar,
      cars,
      onSelectCar: handleSelectCar,
    },
  };
  const stationsState: StationsState = {
    totalCount: stations.length,
    loading: stationsLoading,
    error: stationsError,
    onRetry: handleRetryStations,
    onClearFilters: handleClearFilters,
  };

  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: isMdUp ? `${DRAWER_WIDTH}px 1fr` : "1fr",
        // The screen minus the app bar: its toolbar plus a 1px border.
        height: { xs: "calc(100dvh - 57px)", sm: "calc(100dvh - 65px)" },
      }}
    >
      {isMdUp ? (
        <Box
          sx={{
            borderRight: `1px solid ${UI.border2}`,
            backgroundColor: UI.surface2,
            overflow: "auto",
          }}
        >
          <FiltersPanel
            {...filters}
            stations={filtered}
            stationsState={stationsState}
            selectedId={selectedId}
            onFocusStation={(station) => handleSelectStation(station.id)}
            notice={lowBatteryEntry}
          />
        </Box>
      ) : null}

      <MapPanel
        stationData={{
          stations: filtered,
          bounds,
          selectedId,
          selectedStation,
          onSelectStation: handleSelectStation,
          onClearSelection: () => updateSearch({ selectedId: null }),
        }}
        mapActions={{
          onViewDetails: (stationId) => navigate(`/station/${stationId}`),
          onOpenMaps: openGoogleMaps,
        }}
        viewState={{
          isMdUp,
          isSideways,
          onRequestLocation: handleRequestLocation,
          locationLoading: geo.loading,
          userLoc: geo.loc,
          initialView: view,
          fitToken: pageMovesMap ? loadCount : null,
          focusUserToken: pageMovesMap && geo.loc ? geo.requestId : 0,
          onInteract: handleInteract,
          onViewportChange: handleViewportChange,
        }}
        search={
          isMdUp ? null : (
            <PhoneSearchBar
              {...filters}
              onOpenFilters={() => setOpenSheet("filters")}
              batteryPercent={batteryPercent}
              onLowBattery={handleLowBattery}
            />
          )
        }
        summary={
          isMdUp ? null : (
            <NearbySummary
              {...stationsState}
              stations={filtered}
              radiusKm={radiusKm}
              onOpenList={() => setOpenSheet("stations")}
              onWiden={() => updateSearch({ radiusKm: MAX_RADIUS_KM })}
            />
          )
        }
      />

      {isMdUp ? null : (
        <>
          <PhoneSheet
            open={openSheet === "filters"}
            title={t("filters.title")}
            onClose={() => setOpenSheet(null)}
            footer={
              <Stack direction="row" spacing={1}>
                <Button
                  onClick={handleClearFilters}
                  sx={{
                    flexShrink: 0,
                    textTransform: "none",
                    color: UI.text2,
                    fontWeight: 700,
                  }}
                >
                  {t("stations.clearFilters")}
                </Button>
                <Button
                  fullWidth
                  variant="contained"
                  onClick={() => setOpenSheet(null)}
                  sx={{
                    textTransform: "none",
                    borderRadius: 3,
                    fontWeight: 800,
                    color: "white",
                    background: UI.brandGradStrong,
                    boxShadow: "none",
                  }}
                >
                  {t("filters.show", { count: filtered.length })}
                </Button>
              </Stack>
            }
          >
            <FilterControls {...filters} />
          </PhoneSheet>

          <PhoneSheet
            open={openSheet === "stations"}
            title={t("stations.within", {
              count: filtered.length,
              radius: radiusKm,
            })}
            onClose={() => setOpenSheet(null)}
          >
            <Stack spacing={1.5}>
              {lowBatteryEntry}
              <StationsList
                {...stationsState}
                hideHeading
                stations={filtered}
                selectedId={selectedId}
                onFocusStation={(station) => handleSelectStation(station.id)}
              />
            </Stack>
          </PhoneSheet>
        </>
      )}

      <LowBatteryDialog
        open={lowBatteryOpen}
        onClose={() => setLowBatteryOpen(false)}
        car={activeCar}
        location={geo}
        onLocate={locate}
      />

      {/* That window says so itself, and this would lie on top of it. */}
      {lowBatteryOpen ? null : (
        <OfflineBanner
          isOnline={isOnline}
          usingCachedData={usingCachedData}
          savedAt={cachedSavedAt}
        />
      )}

      <Snackbar
        open={showDemoHint}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
        onClose={(_, reason) => {
          if (reason === "clickaway") return;
          setShowDemoHint(false);
        }}
        sx={NOTICE_SX}
      >
        <Alert
          severity="info"
          onClose={() => setShowDemoHint(false)}
          sx={{
            maxWidth: 460,
            borderRadius: 3,
            backgroundColor: UI.surface,
            color: UI.text,
            border: `1px solid ${UI.border}`,
            boxShadow: UI.shadow,
            "& .MuiAlert-icon": { color: UI.brand },
          }}
        >
          {t("demoHint")}
        </Alert>
      </Snackbar>

      <Snackbar
        open={Boolean(carError)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
        autoHideDuration={8000}
        onClose={() => setCarError(null)}
        sx={NOTICE_SX}
      >
        <Alert
          severity="error"
          variant="filled"
          onClose={() => setCarError(null)}
          sx={{ maxWidth: 460 }}
        >
          {carError}
        </Alert>
      </Snackbar>

      <Snackbar
        open={locationRequested && !geo.loading && Boolean(geo.error)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
        autoHideDuration={8000}
        onClose={() => setLocationRequested(false)}
        sx={NOTICE_SX}
      >
        <Alert
          severity="warning"
          variant="filled"
          onClose={() => setLocationRequested(false)}
          sx={{ maxWidth: 460 }}
        >
          {geo.error}
        </Alert>
      </Snackbar>
    </Box>
  );
}
