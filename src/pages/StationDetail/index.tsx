import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Snackbar,
  Stack,
  Typography,
  useMediaQuery,
} from "@mui/material";
import { useLocation, useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { UI } from "../../theme/theme";
import {
  cancelChargingSession,
  completeChargingSession,
  startChargingSession,
} from "../../api/charging";
import {
  fetchActiveTicketForStation,
  requestChargingTicket,
} from "../../api/tickets";
import { useGeoLocation } from "../../hooks/geolocation-hook";
import { haversineKm } from "../../utils/distance";
import { useAppDispatch, useAppSelector } from "../../app/hooks";
import { logout, setCars } from "../../features/auth/authSlice";
import { clearAuthStorage, persistCarsToStorage } from "../Profile/profileStorage";
import {
  DEFAULT_NOTIFY_AT_PERCENT,
  getPaymentMethods,
  TICKET_KWH,
  TOTAL_CHARGE_MINUTES,
} from "./constants";
import { useTicketQuote } from "./hooks/useTicketQuote";
import ReserveDialog from "./components/ReserveDialog";
import CheckInDialog from "./components/CheckInDialog";
import { createStationCheckIn, type CheckInOutcome } from "../../api/checkIns";
import { createReservation } from "../../api/reservations";
import { formatCurrency } from "../../utils/distance";
import type { ChargingStatus, Station, Ticket } from "./types";
import type { ChargingSpeed, ConnectorType } from "../../models/model";
import StationOverviewSection from "./components/StationOverviewSection";
import ConnectorsSection from "./components/ConnectorsSection";
import AmenitiesSection from "./components/AmenitiesSection";
import ActionsCard from "./components/ActionsCard";
import PricingSection from "./components/PricingSection";
import CoordinatesSection from "./components/CoordinatesSection";
import PaymentDialog, {
  type PaymentDialogState,
  type PaymentPricing,
  type PaymentSelection,
  type PaymentTicketConfig,
} from "./components/PaymentDialog";
import ChargingDialog, {
  type ChargingDialogState,
  type ChargingProgressData,
} from "./components/ChargingDialog";
import ShareDialog from "./components/ShareDialog";
import { checkSessionStatus } from "../../utils/session";
import StartChargingDialog from "./components/StartChargingDialog";
import ReviewsSection from "./components/ReviewsSection";
import {
  requestNotificationPermission,
  showBrowserNotification,
} from "../../utils/notifications";
import {
  buildChargingSocketUrl,
  buildTicketFromServer,
  isVehicleCharging,
  toChargingSpeed,
  toCleanString,
  toDateMs,
  toProgressPercent,
} from "./parsing";
import { useStationData } from "./hooks/useStationData";
import { useReportShare } from "./hooks/useReportShare";
import { useStartChargingSelection } from "./hooks/useStartChargingSelection";

/**
 * ChargeFinder - Station Detail Page (Canvas-safe) - LIGHT MODE
 *
 * Canvas notes:
 * - No react-router required.
 * - No Leaflet.
 * - Uses safe browser-only actions.
 */

// Never mask the action/pricing buttons longer than this while resolving the active
// ticket, even if the endpoint is slow/unreachable (its own request timeout is 15s).
const TICKET_STATUS_LOADING_CAP_MS = 5000;

// WebSocket reconnect pacing. Full jitter over an exponentially growing ceiling:
// a redeploy disconnects every client at the same instant, so a fixed backoff
// would bring them all back in lockstep.
const RECONNECT_BASE_DELAY_MS = 1000;
const RECONNECT_MAX_DELAY_MS = 30_000;

export default function StationDetailPage() {
  const isMdUp = useMediaQuery("(min-width:900px)", {
    noSsr: true,
    defaultMatches: true,
  });

  const { t } = useTranslation("stationDetail");
  const { id: stationId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useAppDispatch();
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const currentUserId = useAppSelector((state) => state.auth.userId);
  const userRole = useAppSelector((state) => state.auth.role);
  const cars = useAppSelector((state) => state.auth.cars);
  const activeCarId = useAppSelector((state) => state.auth.activeCarId);

  const paymentMethods = useMemo(() => getPaymentMethods(t), [t]);
  const chargeFinderAccountLabel = t("chargingDialog.chargeFinderAccount");

  // Demo selector for canvas. In your app, stationId will come from route params.
  //   const [stationId, setStationId] = useState("st-001");
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [selectedPaymentId, setSelectedPaymentId] = useState(
    paymentMethods[0].id
  );
  const [chargingSpeed, setChargingSpeed] = useState<ChargingSpeed>("NORMAL");
  const [ticketKwhInput, setTicketKwhInput] = useState("");
  const [ticketKwhTouched, setTicketKwhTouched] = useState(false);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [ticketRequestError, setTicketRequestError] = useState<string | null>(
    null
  );
  const [ticketErrorToast, setTicketErrorToast] = useState<string | null>(null);
  const [ticketRequestLoading, setTicketRequestLoading] = useState(false);
  // True while we're still fetching whether the user has an active/charging ticket
  // at this station (on mount / re-entry). Keeps the action + pricing buttons in a
  // loading state so they don't flash "Buy ticket" before flipping to "Charging".
  const [ticketStatusLoading, setTicketStatusLoading] = useState(
    () => isAuthenticated
  );
  const [chargingOpen, setChargingOpen] = useState(false);
  const [chargingProgress, setChargingProgress] = useState(0);
  const [chargingStatus, setChargingStatus] = useState<ChargingStatus>("idle");
  const [chargingCancelled, setChargingCancelled] = useState(false);
  const [chargingRequestLoading, setChargingRequestLoading] = useState(false);
  const [chargingRequestError, setChargingRequestError] = useState<
    string | null
  >(null);
  const [chargingBatteryPercent, setChargingBatteryPercent] = useState<
    number | null
  >(null);
  // True between an unexpected socket close and the next successful open, so the
  // UI can stop presenting the last received progress as if it were still live.
  const [socketReconnecting, setSocketReconnecting] = useState(false);
  const [reserveOpen, setReserveOpen] = useState(false);
  const [reserveSubmitting, setReserveSubmitting] = useState(false);
  const [reserveError, setReserveError] = useState<string | null>(null);
  const [reserveConfirmed, setReserveConfirmed] = useState(false);
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [checkInSubmitting, setCheckInSubmitting] = useState(false);
  const [checkInError, setCheckInError] = useState<string | null>(null);
  const [checkInThanks, setCheckInThanks] = useState(false);
  const [estimatedCompletionAt, setEstimatedCompletionAt] = useState<
    number | null
  >(null);
  const [sessionMessage, setSessionMessage] = useState<string | null>(null);
  // Charge notifications: opt-in "notify me at %" threshold + the in-app toast text.
  const [notifyAtPercent, setNotifyAtPercent] = useState<number | null>(
    DEFAULT_NOTIFY_AT_PERCENT
  );
  const [chargeNotice, setChargeNotice] = useState<string | null>(null);
  const chargingCompleteRequested = useRef(false);
  const chargingVehicleIdRef = useRef<string | null>(null);

  // "Latest callback" ref so the WebSocket handler (subscribed on [stationId] only)
  // can build notification text from the CURRENT station name / translations without
  // re-opening the socket on every re-render.
  const chargeNotifyRef = useRef<
    (kind: "target" | "complete", percent?: number) => void
  >(() => {});
  chargeNotifyRef.current = (kind, percent) => {
    const stationName = station?.name ?? t("overview.stationFallback");
    if (kind === "complete") {
      const body = t("notify.completeBody", { station: stationName });
      showBrowserNotification(t("notify.completeTitle"), {
        body,
        tag: `charge-complete-${stationId ?? ""}`,
      });
      setChargeNotice(body);
      return;
    }
    const pct = percent ?? 0;
    const body = t("notify.targetBody", { percent: pct, station: stationName });
    showBrowserNotification(t("notify.targetTitle", { percent: pct }), {
      body,
      tag: `charge-target-${stationId ?? ""}`,
    });
    setChargeNotice(body);
  };

  const geo = useGeoLocation();
  const userCenter = geo.loc ?? { lat: -6.2, lng: 106.8167 };

  const { loading, station, loadError, refreshStation } =
    useStationData(stationId);

  // Report state is intentionally not consumed: the report control is withdrawn
  // until submitReport has a real endpoint (Phase 3). ReportDialog and its tests
  // are kept so wiring it back up is a one-line change.
  const { shareOpen, setShareOpen, openGoogleMaps } = useReportShare(station);

  const selectedPayment = useMemo(
    () =>
      paymentMethods.find((method) => method.id === selectedPaymentId) ??
      paymentMethods[0],
    [paymentMethods, selectedPaymentId]
  );

  const remainingMinutes = Math.max(
    0,
    Math.ceil(((100 - chargingProgress) / 100) * TOTAL_CHARGE_MINUTES)
  );
  const displayChargingPercent = useMemo(
    () => chargingBatteryPercent ?? chargingProgress,
    [chargingBatteryPercent, chargingProgress]
  );
  const estimatedRemainingMinutes = useMemo(() => {
    if (!estimatedCompletionAt) return null;
    const diffMs = estimatedCompletionAt - Date.now();
    if (!Number.isFinite(diffMs)) return null;
    return Math.max(0, Math.ceil(diffMs / 60000));
  }, [chargingProgress, chargingStatus, estimatedCompletionAt]);

  const distanceKm = useMemo(() => {
    if (!station) return null;
    return haversineKm(userCenter, { lat: station.lat, lng: station.lng });
  }, [station, userCenter]);

  const activeCar = useMemo(
    () => cars.find((c) => c.id === activeCarId) ?? null,
    [cars, activeCarId]
  );
  const activeCarBatteryCapacity = Number.isFinite(activeCar?.batteryCapacity)
    ? Number(activeCar?.batteryCapacity)
    : null;
  const activeCarBatteryPercent = Number.isFinite(activeCar?.batteryPercent)
    ? Number(activeCar?.batteryPercent)
    : null;
  const activeStationId = station?.id ?? null;
  const hasAvailableVehicles = useMemo(
    () => cars.some((car) => !isVehicleCharging(car)),
    [cars]
  );

  const {
    startChargingOpen,
    setStartChargingOpen,
    selectedConnectorType,
    setSelectedConnectorType,
    selectedVehicleId,
    setSelectedVehicleId,
    preferredConnectorType,
    availableConnectorTypes,
  } = useStartChargingSelection({ station, activeCar, cars, activeCarId });

  const isCompatible = useMemo(() => {
    if (!activeCar || !station || !activeCar.connectorTypes.length) return null;
    return station.connectors.some((c) =>
      activeCar.connectorTypes.includes(c.type)
    );
  }, [activeCar, station]);

  const effectiveBatteryPercent = useMemo(() => {
    if (Number.isFinite(chargingBatteryPercent)) {
      return Math.min(100, Math.max(0, Number(chargingBatteryPercent)));
    }
    if (Number.isFinite(activeCarBatteryPercent)) {
      return Math.min(100, Math.max(0, Number(activeCarBatteryPercent)));
    }
    return null;
  }, [chargingBatteryPercent, activeCarBatteryPercent]);

  const defaultTicketKwh = useMemo(() => {
    if (!Number.isFinite(activeCarBatteryCapacity)) return TICKET_KWH;
    if (activeCarBatteryCapacity == null) return TICKET_KWH;
    if (effectiveBatteryPercent == null) return TICKET_KWH;
    const remainingKwh =
      ((100 - effectiveBatteryPercent) / 100) * activeCarBatteryCapacity;
    if (!Number.isFinite(remainingKwh)) return TICKET_KWH;
    return Math.max(1, Math.round(remainingKwh * 10) / 10);
  }, [activeCarBatteryCapacity, effectiveBatteryPercent]);

  const parsedTicketKwh = useMemo(() => {
    const trimmed = ticketKwhInput.trim();
    if (!trimmed) return null;
    const value = Number(trimmed);
    return Number.isFinite(value) ? value : null;
  }, [ticketKwhInput]);
  const hasTicketKwhInput = ticketKwhInput.trim().length > 0;
  const isTicketKwhValid =
    !hasTicketKwhInput || (parsedTicketKwh != null && parsedTicketKwh > 0);

  const ticketKwh = useMemo(() => {
    if (parsedTicketKwh != null && parsedTicketKwh > 0) {
      return parsedTicketKwh;
    }
    return defaultTicketKwh;
  }, [parsedTicketKwh, defaultTicketKwh]);

  // Priced by the server, not here. This used to duplicate the pricer's per-speed
  // fallback chain (FAST -> fast ?? base, ULTRA_FAST -> ultra ?? fast ?? base) in
  // the browser, so the figure the user agreed to and the figure the server would
  // charge were two independent computations, free to disagree.
  const { quote: ticketQuote, loading: ticketQuoteLoading } = useTicketQuote({
    stationId: stationId ?? null,
    ticketKwh,
    chargingSpeed,
    enabled: Boolean(station),
  });

  const ticketPricePerKwh = ticketQuote?.pricePerKwhIdr ?? null;

  useEffect(() => {
    if (ticketKwhTouched) return;
    if (!Number.isFinite(defaultTicketKwh)) return;
    setTicketKwhInput(String(defaultTicketKwh));
  }, [defaultTicketKwh, ticketKwhTouched]);

  const ticketPriceLabel = ticketQuote
    ? formatCurrency("IDR", ticketQuote.amountIdr)
    : ticketQuoteLoading
    ? t("pricing.quoting")
    : "—";
  const ticketPriceLabelRef = useRef(ticketPriceLabel);
  useEffect(() => {
    ticketPriceLabelRef.current = ticketPriceLabel;
  }, [ticketPriceLabel]);
  const chargeFinderAccountLabelRef = useRef(chargeFinderAccountLabel);
  useEffect(() => {
    chargeFinderAccountLabelRef.current = chargeFinderAccountLabel;
  }, [chargeFinderAccountLabel]);
  const deliveredKwh =
    Math.round(((ticketKwh * chargingProgress) / 100) * 10) / 10;

  const canCharge =
    isAuthenticated &&
    station?.status === "AVAILABLE" &&
    (isCompatible ?? true) &&
    !!ticket;
  const canStartCharging = canCharge && chargingStatus !== "charging";
  const isCharging = chargingStatus === "charging";
  const chargingActionLabel =
    chargingStatus === "charging"
      ? t("page.chargingActionView")
      : t("page.chargingActionStart");
  const paymentActionLabel = !isAuthenticated
    ? t("page.paymentLogin")
    : ticket
    ? t("page.paymentChange")
    : t("page.paymentBuy");

  const handleTicketKwhChange = (value: string) => {
    setTicketKwhInput(value);
    if (!ticketKwhTouched) setTicketKwhTouched(true);
  };

  const handleChargingSpeedChange = (value: ChargingSpeed) => {
    setChargingSpeed(value);
  };

  useEffect(() => {
    // Not signed in — there's no ticket to resolve, so nothing to wait on.
    if (!isAuthenticated) {
      setTicketStatusLoading(false);
      return;
    }
    // Station not loaded yet — keep waiting; we fetch once its id is known.
    if (!activeStationId) return;
    setTicketStatusLoading(true);
    const controller = new AbortController();
    let active = true;
    // Safety cap so a slow/hung endpoint can't leave the buy/charge actions masked
    // for the full request timeout — after this we reveal the buttons regardless.
    const capTimer = setTimeout(() => {
      if (active) setTicketStatusLoading(false);
    }, TICKET_STATUS_LOADING_CAP_MS);

    const loadActiveTicket = async () => {
      const result = await fetchActiveTicketForStation(
        activeStationId,
        controller.signal
      );
      if (!active) return;
      clearTimeout(capTimer);
      setTicketStatusLoading(false);
      if (!result.ok) return;

      if (!result.ticket) {
        setTicket(null);
        return;
      }

      const payload =
        result.ticket && typeof result.ticket === "object"
          ? (result.ticket as Record<string, unknown>)
          : {};

      const speedFromTicket =
        toChargingSpeed(payload.chargingSpeed) ??
        toChargingSpeed(payload.charging_speed) ??
        null;
      if (speedFromTicket) {
        setChargingSpeed(speedFromTicket);
      }

      const normalizedTicket = buildTicketFromServer(
        payload,
        ticketPriceLabelRef.current,
        chargeFinderAccountLabelRef.current
      );
      setTicket(normalizedTicket);
      if (normalizedTicket.progressPercent != null) {
        setChargingProgress(normalizedTicket.progressPercent);
      }
      if (normalizedTicket.chargingStatus) {
        setChargingStatus(normalizedTicket.chargingStatus);
      }
    };

    loadActiveTicket();
    return () => {
      active = false;
      clearTimeout(capTimer);
      controller.abort();
    };
  }, [activeStationId, isAuthenticated]);

  // Redirects unauthenticated users to login while preserving return path.
  const handleLoginRedirect = () => {
    const next = encodeURIComponent(
      `${location.pathname}${location.search}${location.hash}`
    );
    navigate(`/login?next=${next}`);
  };

  const invalidateSession = useCallback(
    (message: string | null) => {
      if (message) setSessionMessage(message);
      clearAuthStorage({ setLogoutRedirect: false });
      dispatch(logout());
    },
    [dispatch]
  );

  const ensureSessionValid = useCallback(() => {
    if (!isAuthenticated) return true;
    const result = checkSessionStatus();
    if (result.status === "valid") return true;
    invalidateSession(result.message);
    return false;
  }, [invalidateSession, isAuthenticated]);

  const getVehicleBatteryPercent = useCallback(
    (vehicleId?: string | null) => {
      const targetId = vehicleId ?? activeCarId ?? null;
      if (!targetId) return null;
      const vehicle = cars.find((car) => car.id === targetId);
      const percent = vehicle?.batteryPercent ?? null;
      return Number.isFinite(percent as number) ? Number(percent) : null;
    },
    [activeCarId, cars]
  );

  const updateVehicleChargingStatus = useCallback(
    (vehicleId: string | null, status: string | null) => {
      if (!vehicleId) return;
      if (!cars.length) return;
      const nextCars = cars.map((car) =>
        car.id === vehicleId ? { ...car, chargingStatus: status } : car
      );
      dispatch(
        setCars({
          cars: nextCars,
          activeCarId,
        })
      );
      persistCarsToStorage(nextCars, activeCarId);
    },
    [activeCarId, cars, dispatch]
  );

  // Creates a charging ticket for the selected payment method.
  const handleBuyTicket = async () => {
    if (!ensureSessionValid() || !station || !isAuthenticated) return;
    setTicketRequestError(null);
    setTicketRequestLoading(true);

    const result = await requestChargingTicket({
      stationId: station.id,
      connectorType: preferredConnectorType,
      chargingSpeed,
      ticketKwh,
    });

    if (!result.ok) {
      const fallbackMessage = ticket
        ? t("page.couldNotUpdatePayment")
        : t("page.couldNotRequestTicket");
      const message = result.error || fallbackMessage;
      setTicketRequestError(message);
      setTicketErrorToast(message);
      setTicketRequestLoading(false);
      return;
    }

    const payload = result.ticket ?? {};
    const payloadRecord =
      payload && typeof payload === "object"
        ? (payload as Record<string, unknown>)
        : {};
    const speedFromTicket =
      toChargingSpeed(payloadRecord.chargingSpeed) ??
      toChargingSpeed(payloadRecord.charging_speed) ??
      null;
    if (speedFromTicket) {
      setChargingSpeed(speedFromTicket);
    }
    const ticketId =
      toCleanString(payloadRecord.id ?? payloadRecord._id) ||
      `TICKET-${Date.now()}`;
    const purchasedAt =
      typeof payloadRecord.createdAt === "string"
        ? payloadRecord.createdAt
        : new Date().toISOString();

    setTicket({
      id: ticketId,
      methodId: selectedPayment.id,
      methodLabel: selectedPayment.label,
      priceLabel: ticketPriceLabel,
      purchasedAt,
    });
    setPaymentOpen(false);
    setTicketRequestLoading(false);
  };

  // Starts charging by calling the backend endpoint.
  const handleStartCharging = async (
    connectorType?: ConnectorType | null,
    vehicleId?: string | null
  ) => {
    if (!ensureSessionValid()) return;
    if (!canStartCharging || !station || chargingRequestLoading) return;
    setChargingRequestLoading(true);
    setChargingRequestError(null);
    setChargingCancelled(false);
    const initialBatteryPercent = getVehicleBatteryPercent(vehicleId);

    const result = await startChargingSession({
      stationId: station.id,
      connectorType: connectorType ?? undefined,
      vehicleId: vehicleId ?? undefined,
      notifyAtPercent,
    });
    if (!result.ok) {
      setChargingRequestError(result.error || t("page.couldNotStartCharging"));
      setChargingBatteryPercent(null);
      setChargingRequestLoading(false);
      return;
    }

    if (result.ticket && typeof result.ticket === "object") {
      const ticketPayload = result.ticket as Record<string, unknown>;
      const batteryPercentFromTicket =
        toProgressPercent(ticketPayload.batteryPercentage) ??
        toProgressPercent(ticketPayload.battery_percent) ??
        null;
      const normalizedTicket = buildTicketFromServer(
        ticketPayload,
        ticketPriceLabel,
        chargeFinderAccountLabel
      );
      setTicket(normalizedTicket);
      if (batteryPercentFromTicket != null) {
        setChargingBatteryPercent(batteryPercentFromTicket);
      } else if (initialBatteryPercent != null) {
        setChargingBatteryPercent(initialBatteryPercent);
      } else {
        setChargingBatteryPercent(null);
      }
      if (normalizedTicket.progressPercent != null) {
        setChargingProgress(normalizedTicket.progressPercent);
      } else {
        setChargingProgress(0);
      }
      if (normalizedTicket.chargingStatus) {
        setChargingStatus(normalizedTicket.chargingStatus);
      } else {
        setChargingStatus("charging");
      }
    } else {
      setChargingProgress(0);
      setChargingStatus("charging");
      if (initialBatteryPercent != null) {
        setChargingBatteryPercent(initialBatteryPercent);
      } else {
        setChargingBatteryPercent(null);
      }
    }

    if (vehicleId) {
      chargingVehicleIdRef.current = vehicleId;
      updateVehicleChargingStatus(vehicleId, "CHARGING");
    }
    chargingCompleteRequested.current = false;
    await refreshStation();
    setEstimatedCompletionAt(null);
    setChargingOpen(true);
    setChargingRequestLoading(false);
  };

  // Every connector the STATION has, not just the ones the active car fits.
  // Reserving is planning ahead — the user may be booking for a different vehicle,
  // or may not have added one yet.
  const stationConnectorTypes = useMemo(() => {
    if (!station) return [] as ConnectorType[];
    return [...new Set(station.connectors.map((connector) => connector.type))];
  }, [station]);

  const handleSubmitCheckIn = async (args: {
    outcome: CheckInOutcome;
    connectorType: ConnectorType | null;
    note: string;
  }) => {
    // geo.loc, never userCenter: the latter falls back to a Jakarta default, and
    // sending that as "where I am" would pass the server's proximity gate for any
    // Jakarta station without the reporter having been near one.
    if (!stationId || !geo.loc) return;

    setCheckInSubmitting(true);
    setCheckInError(null);

    const result = await createStationCheckIn({
      stationId,
      outcome: args.outcome,
      connectorType: args.connectorType,
      note: args.note,
      lat: geo.loc.lat,
      lng: geo.loc.lng,
    });
    setCheckInSubmitting(false);

    if (!result.ok) {
      setCheckInError(result.error ?? null);
      return;
    }

    setCheckInOpen(false);
    setCheckInThanks(true);
    // The station's trust aggregate just changed; pull the fresh copy rather than
    // patching it locally from the response.
    void refreshStation();
  };

  const handleOpenReserve = () => {
    setReserveError(null);
    setReserveOpen(true);
  };

  const handleConfirmReserve = async (args: {
    connectorType: ConnectorType;
    startTime: string;
    endTime: string;
    vehicleId: string | null;
  }) => {
    if (!stationId) return;
    setReserveSubmitting(true);
    setReserveError(null);

    const result = await createReservation({ stationId, ...args });
    setReserveSubmitting(false);

    if (!result.ok) {
      // Kept open with the reason shown: the common rejection is "no capacity for
      // that window", and closing would leave the user to guess whether it worked
      // and force them to rebuild the whole booking.
      setReserveError(result.error ?? null);
      return;
    }

    setReserveOpen(false);
    setReserveConfirmed(true);
  };

  const handleChargingAction = () => {
    // This click is a user gesture, so request notification permission here too —
    // it covers sessions adopted on reload/reconnect (not just fresh starts), where
    // the confirm-start gesture never happened. The browser only prompts once.
    void requestNotificationPermission();
    if (chargingStatus === "charging") {
      setChargingOpen(true);
      return;
    }
    if (!ensureSessionValid()) return;
    if (!availableConnectorTypes.length) {
      setChargingRequestError(t("page.noConnectorsAvailable"));
      return;
    }
    if (cars.length > 0 && !hasAvailableVehicles) {
      setChargingRequestError(t("page.allVehiclesAlreadyCharging"));
      return;
    }
    setChargingRequestError(null);
    setStartChargingOpen(true);
  };

  const handleConfirmStartCharging = async () => {
    if (!selectedConnectorType) return;
    if (cars.length > 0) {
      if (!selectedVehicleId) {
        setChargingRequestError(t("page.selectVehicleNotCharging"));
        return;
      }
      const selectedVehicle =
        cars.find((car) => car.id === selectedVehicleId) ?? null;
      if (selectedVehicle && isVehicleCharging(selectedVehicle)) {
        setChargingRequestError(t("page.vehicleAlreadyCharging"));
        return;
      }
    }
    setChargingRequestError(null);
    setStartChargingOpen(false);
    // Ask for notification permission from this user gesture so charge-complete /
    // target-% alerts can be shown. Fire-and-forget; the browser only prompts once.
    void requestNotificationPermission();
    await handleStartCharging(selectedConnectorType, selectedVehicleId);
  };

  // Opens the payment dialog or redirects to login if needed.
  const handlePaymentOpen = () => {
    if (!ensureSessionValid()) return;
    if (isCharging) return;
    if (!isAuthenticated) {
      handleLoginRedirect();
      return;
    }
    setTicketRequestError(null);
    setPaymentOpen(true);
  };

  const handleClosePayment = () => {
    setPaymentOpen(false);
    setTicketRequestError(null);
  };

  const handleCloseCharging = () => {
    setChargingOpen(false);
    if (chargingStatus === "done") {
      setChargingStatus("idle");
      setChargingProgress(0);
      setChargingCancelled(false);
    }
  };

  // Stops charging by cancelling the active session.
  const handleStopCharging = async () => {
    if (!ensureSessionValid()) return;
    if (!station || chargingRequestLoading) return;
    setChargingRequestLoading(true);
    setChargingRequestError(null);

    let result = await cancelChargingSession({ stationId: station.id });
    if (!result.ok) {
      const fallback = await completeChargingSession({
        stationId: station.id,
        cancel: true,
      });
      if (!fallback.ok) {
        setChargingRequestError(
          fallback.error || result.error || t("page.couldNotStopCharging")
        );
        setChargingRequestLoading(false);
        return;
      }
      result = fallback;
    }

    if (result.ticket && typeof result.ticket === "object") {
      const ticketPayload = result.ticket as Record<string, unknown>;
      const progressFromTicket =
        toProgressPercent(ticketPayload.progressPercent) ??
        toProgressPercent(ticketPayload.progress_percent) ??
        null;
      const batteryPercentFromTicket =
        toProgressPercent(ticketPayload.batteryPercentage) ??
        toProgressPercent(ticketPayload.battery_percent) ??
        null;
      if (progressFromTicket != null) {
        setChargingProgress(progressFromTicket);
      }
      if (batteryPercentFromTicket != null) {
        setChargingBatteryPercent(batteryPercentFromTicket);
      }
    }

    chargingCompleteRequested.current = true;
    setChargingStatus("done");
    setChargingCancelled(true);
    setTicket(null);
    setEstimatedCompletionAt(null);
    await refreshStation();
    setChargingRequestLoading(false);
  };

  useEffect(() => {
    if (chargingStatus !== "done") return;
    if (!chargingVehicleIdRef.current) return;
    updateVehicleChargingStatus(chargingVehicleIdRef.current, null);
    chargingVehicleIdRef.current = null;
  }, [chargingStatus, updateVehicleChargingStatus]);

  useEffect(() => {
    if (isAuthenticated) return;
    setPaymentOpen(false);
    setTicket(null);
    setTicketRequestError(null);
    setTicketRequestLoading(false);
    setChargingOpen(false);
    setChargingProgress(0);
    setChargingStatus("idle");
    setChargingCancelled(false);
    setChargingRequestError(null);
    setChargingRequestLoading(false);
    setEstimatedCompletionAt(null);
    setChargingBatteryPercent(null);
    chargingCompleteRequested.current = false;
    chargingVehicleIdRef.current = null;
  }, [isAuthenticated]);

  useEffect(() => {
    if (!stationId) return;
    const socketUrl = buildChargingSocketUrl(stationId);
    if (!socketUrl) return;

    // The socket previously had onerror but NO onclose, so a tab suspension, a
    // 4G/Wi-Fi handoff or a backend redeploy left it dead while the UI carried on
    // showing the last progress value as though it were live. The server now
    // closes with 1012 Service Restart on deploy; retrying is the other half of
    // that contract.
    let cancelled = false;
    let socket: WebSocket | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;

    // Full jitter: after a redeploy every client is disconnected at the same
    // instant, so a fixed backoff would reconnect them all in lockstep.
    const nextDelayMs = () => {
      const ceiling = Math.min(
        RECONNECT_MAX_DELAY_MS,
        RECONNECT_BASE_DELAY_MS * 2 ** attempt
      );
      return Math.random() * ceiling;
    };

    // Applies WebSocket payloads to charging state.
    const handleChargingPayload = (payload: Record<string, unknown>) => {
      const type = toCleanString(payload.type).toLowerCase();
      const ticketPayload =
        payload.ticket && typeof payload.ticket === "object"
          ? (payload.ticket as Record<string, unknown>)
          : null;
      const completedTicketPayload =
        payload.completedTicket && typeof payload.completedTicket === "object"
          ? (payload.completedTicket as Record<string, unknown>)
          : null;
      const cancelledTicketPayload =
        payload.cancelledTicket && typeof payload.cancelledTicket === "object"
          ? (payload.cancelledTicket as Record<string, unknown>)
          : null;
      const progressFromPayload =
        toProgressPercent(payload.progressPercent) ??
        toProgressPercent(ticketPayload?.progressPercent) ??
        toProgressPercent(completedTicketPayload?.progressPercent) ??
        toProgressPercent(cancelledTicketPayload?.progressPercent) ??
        null;
      const batteryPercentFromPayload =
        toProgressPercent(payload.batteryPercentage) ??
        toProgressPercent(payload.battery_percent) ??
        toProgressPercent(ticketPayload?.batteryPercentage) ??
        toProgressPercent(ticketPayload?.battery_percent) ??
        toProgressPercent(completedTicketPayload?.batteryPercentage) ??
        toProgressPercent(completedTicketPayload?.battery_percent) ??
        toProgressPercent(cancelledTicketPayload?.batteryPercentage) ??
        toProgressPercent(cancelledTicketPayload?.battery_percent) ??
        null;
      const estimatedCompletionMs =
        toDateMs(payload.estimatedCompletionAt) ??
        toDateMs(payload.estimateeedCompletionAt) ??
        toDateMs(payload.estimated_completion_at) ??
        toDateMs(ticketPayload?.estimatedCompletionAt) ??
        toDateMs(ticketPayload?.estimateeedCompletionAt) ??
        toDateMs(ticketPayload?.estimated_completion_at) ??
        toDateMs(cancelledTicketPayload?.estimatedCompletionAt) ??
        toDateMs(cancelledTicketPayload?.estimateeedCompletionAt) ??
        toDateMs(cancelledTicketPayload?.estimated_completion_at) ??
        null;

      // One-shot "notify me at X%" event — fire the alert without touching the
      // charging state (progress continues via its own messages).
      if (type === "target-reached") {
        const targetPercent =
          toProgressPercent(payload.notifyAtPercent) ??
          toProgressPercent(payload.batteryPercentage) ??
          undefined;
        chargeNotifyRef.current("target", targetPercent);
        return;
      }

      if (type === "completed") {
        setChargingStatus("done");
        setChargingCancelled(false);
        setChargingProgress(progressFromPayload ?? 100);
        setTicket(null);
        setEstimatedCompletionAt(null);
        setChargingBatteryPercent(batteryPercentFromPayload ?? 100);
        chargingCompleteRequested.current = true;
        chargeNotifyRef.current("complete");
        return;
      }

      if (type === "cancelled" || type === "canceled") {
        setChargingStatus("done");
        setChargingCancelled(true);
        if (progressFromPayload != null) {
          setChargingProgress(progressFromPayload);
        }
        if (batteryPercentFromPayload != null) {
          setChargingBatteryPercent(batteryPercentFromPayload);
        }
        setTicket(null);
        setEstimatedCompletionAt(null);
        chargingCompleteRequested.current = true;
        return;
      }

      if (type === "initial" && !ticketPayload) {
        setTicket(null);
        setChargingStatus("idle");
        setChargingProgress(0);
        setEstimatedCompletionAt(null);
        setChargingBatteryPercent(null);
        setChargingCancelled(false);
        chargingCompleteRequested.current = false;
        return;
      }

      if (ticketPayload) {
        const normalizedTicket = buildTicketFromServer(
          ticketPayload,
          ticketPriceLabelRef.current,
          chargeFinderAccountLabelRef.current
        );
        setTicket(normalizedTicket);
        if (normalizedTicket.progressPercent != null) {
          setChargingProgress(normalizedTicket.progressPercent);
        }
        if (normalizedTicket.chargingStatus) {
          setChargingStatus(normalizedTicket.chargingStatus);
        }
      }

      if (progressFromPayload != null) {
        setChargingProgress(progressFromPayload);
        if (progressFromPayload >= 100) {
          setChargingStatus("done");
          setChargingCancelled(false);
          if (!chargingCompleteRequested.current) {
            chargingCompleteRequested.current = true;
            completeChargingSession({ stationId }).catch(() => {
              // ignore background completion errors
            });
          }
        }
      }

      if (batteryPercentFromPayload != null) {
        setChargingBatteryPercent(batteryPercentFromPayload);
      }

      if (estimatedCompletionMs != null) {
        setEstimatedCompletionAt(estimatedCompletionMs);
      }

      if (type === "started") {
        setChargingStatus("charging");
        setChargingCancelled(false);
        setChargingOpen(true);
        chargingCompleteRequested.current = false;
      }

      if (type === "progress" && progressFromPayload != null) {
        setChargingStatus("charging");
        setChargingCancelled(false);
      }
    };

    const connect = () => {
      if (cancelled) return;
      const next = new WebSocket(socketUrl);
      socket = next;

      next.onopen = () => {
        if (cancelled) return;
        // The server replies to every connection with an `initial` frame carrying
        // the current ticket, so a successful reopen also reconciles whatever the
        // client missed while it was disconnected.
        attempt = 0;
        setSocketReconnecting(false);
      };

      next.onmessage = (event) => {
        if (cancelled) return;
        try {
          const payload = JSON.parse(event.data) as Record<string, unknown>;
          handleChargingPayload(payload);
        } catch {
          // ignore malformed WebSocket payloads
        }
      };

      next.onerror = () => {
        next.close();
      };

      next.onclose = () => {
        if (cancelled) return;
        // Never present stale progress as live.
        setSocketReconnecting(true);
        retryTimer = setTimeout(connect, nextDelayMs());
        attempt += 1;
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      setSocketReconnecting(false);
      socket?.close();
    };
  }, [stationId]);


  if (!loading && !station) {
    return (
      <Box sx={{ minHeight: "100dvh", backgroundColor: UI.bg }}>
        <Box
          sx={{
            px: { xs: 2, md: 3 },
            py: { xs: 2, md: 3 },
            maxWidth: 720,
            mx: "auto",
          }}
        >
          <Card
            variant="outlined"
            sx={{
              borderRadius: 5,
              borderColor: UI.border2,
              background: UI.surface,
              boxShadow: UI.shadow,
            }}
          >
            <CardContent sx={{ p: { xs: 2.25, sm: 3 } }}>
              <Stack spacing={1.5}>
                <Typography sx={{ fontWeight: 900, color: UI.text, fontSize: 22 }}>
                  {t("page.stationUnavailable")}
                </Typography>
                <Typography sx={{ color: UI.text2 }}>
                  {loadError || t("page.couldNotLoadStation")}
                </Typography>
                <Button
                  variant="outlined"
                  onClick={() => navigate("/")}
                  sx={{
                    textTransform: "none",
                    borderRadius: 3,
                    borderColor: UI.border,
                    color: UI.text,
                    alignSelf: "flex-start",
                  }}
                >
                  {t("page.backToMap")}
                </Button>
              </Stack>
            </CardContent>
          </Card>
        </Box>
      </Box>
    );
  }

  return (
    <Box sx={{ minHeight: "100dvh", backgroundColor: UI.bg }}>
      <Box
        sx={{
          px: { xs: 2, md: 3 },
          py: { xs: 2, md: 3 },
          display: "grid",
          gap: 2,
          gridTemplateColumns: isMdUp ? "1.2fr 0.8fr" : "1fr",
          alignItems: "start",
        }}
      >
        <Stack spacing={2}>
          <StationOverviewSection
            loading={loading}
            station={station}
            activeCar={activeCar}
            isCompatible={isCompatible}
            distanceKm={distanceKm}
          />
          <ConnectorsSection loading={loading} station={station} />
          <AmenitiesSection loading={loading} station={station} />
        </Stack>

        <Stack spacing={2}>
          <ActionsCard
            loading={loading}
            station={station}
            isAuthenticated={isAuthenticated}
            hasTicket={!!ticket}
            activeCar={activeCar}
            isCompatible={isCompatible}
            canCharge={canCharge}
            chargingActionLabel={chargingActionLabel}
            onChargingAction={handleChargingAction}
            onReserve={isAuthenticated ? handleOpenReserve : undefined}
            onCheckIn={
              isAuthenticated
                ? () => {
                    setCheckInError(null);
                    setCheckInOpen(true);
                  }
                : undefined
            }
            onOpenMaps={openGoogleMaps}
            chargingError={chargingRequestError}
            chargingLoading={chargingRequestLoading}
            statusLoading={ticketStatusLoading}
          />
          <PricingSection
            loading={loading}
            station={station}
            paymentActionLabel={paymentActionLabel}
            paymentDisabled={isCharging}
            onPaymentOpen={handlePaymentOpen}
            statusLoading={ticketStatusLoading}
          />
          <CoordinatesSection loading={loading} station={station} />
        </Stack>
      </Box>

      <Box sx={{ px: { xs: 2, md: 3 }, pb: { xs: 2, md: 3 } }}>
        <ReviewsSection
          stationId={stationId}
          isAuthenticated={isAuthenticated}
          currentUserId={currentUserId}
          isAdmin={userRole === "admin"}
          onReviewsChanged={refreshStation}
        />
      </Box>

      <PaymentDialog
        dialogState={
          {
            open: paymentOpen && isAuthenticated,
            onClose: handleClosePayment,
            onConfirm: handleBuyTicket,
            canSubmit: !!station && isAuthenticated && isTicketKwhValid,
            hasTicket: !!ticket,
            submitError: ticketRequestError,
            isSubmitting: ticketRequestLoading,
          } satisfies PaymentDialogState
        }
        ticketConfig={
          {
            ticketKwh,
            ticketKwhInput,
            ticketKwhSuggested: defaultTicketKwh,
            ticketKwhValid: isTicketKwhValid,
            onTicketKwhChange: handleTicketKwhChange,
            chargingSpeed,
            onChargingSpeedChange: handleChargingSpeedChange,
          } satisfies PaymentTicketConfig
        }
        pricing={
          {
            pricePerKwh: ticketPricePerKwh,
            currency: station?.pricing?.currency ?? null,
            ticketPriceLabel,
          } satisfies PaymentPricing
        }
        paymentSelection={
          {
            selectedPaymentId,
            onPaymentChange: setSelectedPaymentId,
            paymentMethods,
          } satisfies PaymentSelection
        }
      />

      <ChargingDialog
        dialogState={
          {
            open: chargingOpen,
            onClose: handleCloseCharging,
            onStop: handleStopCharging,
          } satisfies ChargingDialogState
        }
        chargingProgress={
          {
            status: chargingStatus,
            cancelled: chargingCancelled,
            progress: chargingProgress,
            displayProgress: displayChargingPercent,
            reconnecting: socketReconnecting,
            ticket,
            ticketKwh,
            deliveredKwh,
            remainingMinutes,
            estimatedRemainingMinutes,
          } satisfies ChargingProgressData
        }
      />

      <StartChargingDialog
        open={startChargingOpen}
        onClose={() => setStartChargingOpen(false)}
        connectorTypes={availableConnectorTypes}
        selectedConnectorType={selectedConnectorType}
        onConnectorChange={setSelectedConnectorType}
        vehicles={cars}
        selectedVehicleId={selectedVehicleId}
        onVehicleChange={setSelectedVehicleId}
        notifyAtPercent={notifyAtPercent}
        onNotifyAtPercentChange={setNotifyAtPercent}
        onConfirm={handleConfirmStartCharging}
        isSubmitting={chargingRequestLoading}
      />

      <ShareDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        station={station}
      />

      <CheckInDialog
        open={checkInOpen}
        connectorTypes={stationConnectorTypes}
        userLocation={geo.loc}
        onClose={() => setCheckInOpen(false)}
        onSubmit={handleSubmitCheckIn}
        isSubmitting={checkInSubmitting}
        submitError={checkInError}
      />

      <Snackbar
        open={checkInThanks}
        autoHideDuration={5000}
        onClose={() => setCheckInThanks(false)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert
          onClose={() => setCheckInThanks(false)}
          severity="success"
          variant="filled"
          sx={{ borderRadius: 3 }}
        >
          {t("checkInDialog.thanks")}
        </Alert>
      </Snackbar>

      <ReserveDialog
        open={reserveOpen}
        stationId={stationId ?? ""}
        connectorTypes={stationConnectorTypes}
        vehicles={cars}
        onClose={() => setReserveOpen(false)}
        onConfirm={handleConfirmReserve}
        isSubmitting={reserveSubmitting}
        submitError={reserveError}
      />

      <Snackbar
        open={reserveConfirmed}
        autoHideDuration={5000}
        onClose={() => setReserveConfirmed(false)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert
          onClose={() => setReserveConfirmed(false)}
          severity="success"
          variant="filled"
          sx={{ borderRadius: 3 }}
        >
          {t("reserveDialog.confirmed")}
        </Alert>
      </Snackbar>

      <Snackbar
        open={!!sessionMessage}
        autoHideDuration={4000}
        onClose={() => setSessionMessage(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert
          onClose={() => setSessionMessage(null)}
          severity="warning"
          variant="filled"
          sx={{ borderRadius: 3 }}
        >
          {sessionMessage}
        </Alert>
      </Snackbar>
      <Snackbar
        open={!!ticketErrorToast}
        autoHideDuration={4000}
        onClose={() => setTicketErrorToast(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert
          onClose={() => setTicketErrorToast(null)}
          severity="error"
          variant="filled"
          sx={{ borderRadius: 3 }}
        >
          {ticketErrorToast}
        </Alert>
      </Snackbar>
      <Snackbar
        key={chargeNotice}
        open={!!chargeNotice}
        autoHideDuration={6000}
        onClose={() => setChargeNotice(null)}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
      >
        <Alert
          onClose={() => setChargeNotice(null)}
          severity="success"
          variant="filled"
          sx={{ borderRadius: 3 }}
        >
          {chargeNotice}
        </Alert>
      </Snackbar>
    </Box>
  );
}
