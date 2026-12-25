import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  Skeleton,
  Snackbar,
  Stack,
  Typography,
  useMediaQuery,
} from "@mui/material";
import { useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";

import { createStationCheckIn } from "../../api/checkIns";
import { createReservation } from "../../api/reservations";
import { useAppDispatch, useAppSelector } from "../../app/hooks";
import { logout } from "../../features/auth/authSlice";
import { useGeoLocation } from "../../hooks/geolocation-hook";
import { useDetour } from "../../hooks/useDetour";
import { useCars } from "../../hooks/useCars";
import { useElementHeight } from "../../hooks/useElementHeight";
import { UI } from "../../theme/theme";
import { haversineKm } from "../../utils/distance";
import {
  requestNotificationPermission,
  showBrowserNotification,
} from "../../utils/notifications";
import { checkSessionStatus } from "../../utils/session";
import { buildMapsUrl } from "../MainPage/utils";
import { clearAuthStorage } from "../Profile/profileStorage";
import AmenitiesSection from "./components/AmenitiesSection";
import ChargePanel from "./components/ChargePanel";
import ChargingDialog from "./components/ChargingDialog";
import CheckInDialog from "./components/CheckInDialog";
import ConnectorsSection from "./components/ConnectorsSection";
import PaymentDialog from "./components/PaymentDialog";
import PricingSection from "./components/PricingSection";
import ReserveDialog from "./components/ReserveDialog";
import ReviewsSection from "./components/ReviewsSection";
import ShareDialog from "./components/ShareDialog";
import StartChargingDialog from "./components/StartChargingDialog";
import StationOverviewSection from "./components/StationOverviewSection";
import { useChargingSession } from "./hooks/useChargingSession";
import { useStationAvailability } from "./hooks/useStationAvailability";
import { useStationData } from "./hooks/useStationData";
import { nextStep } from "./nextStep";
import type { Station } from "./types";
import { getSharePayload } from "./utils";

type DialogName =
  | "ticket"
  | "start"
  | "charging"
  | "reserve"
  | "report"
  | "share";

type Notice = { severity: "success" | "info" | "warning"; text: string };

/** One station: whether it is worth driving to, and charging there. */
export default function StationDetailPage() {
  const { id } = useParams();
  // Another station is another page. Nothing of the previous one carries over.
  return <StationDetail key={id} stationId={id} />;
}

function StationDetail({ stationId }: { stationId: string | undefined }) {
  const { t } = useTranslation("stationDetail");
  const navigate = useNavigate();
  const detour = useDetour();
  const dispatch = useAppDispatch();
  const signedIn = useAppSelector((state) => state.auth.isAuthenticated);
  const userId = useAppSelector((state) => state.auth.userId);
  const isAdmin = useAppSelector((state) => state.auth.role === "admin");
  const isWide = useMediaQuery("(min-width:900px)", {
    noSsr: true,
    defaultMatches: true,
  });

  const [dialog, setDialog] = useState<DialogName | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [panelRef, panelHeight] = useElementHeight();
  const reviewsRef = useRef<HTMLDivElement>(null);

  const data = useStationData(stationId);
  const live = useStationAvailability(stationId);
  const station: Station | null =
    data.station && live.connectors
      ? {
          ...data.station,
          connectors: live.connectors,
          status: live.status ?? data.station.status,
          lastUpdatedISO: live.lastUpdatedISO ?? data.station.lastUpdatedISO,
        }
      : data.station;

  const { cars, activeCar, loading: carsLoading, refresh: refreshCars } = useCars();
  // For this visit only. It does not change the driver's active car.
  const [chosenCarId, setChosenCarId] = useState<string | null>(null);
  const carId = chosenCarId ?? activeCar?.id ?? null;

  const geo = useGeoLocation();
  const { requestIfAllowed } = geo;
  useEffect(() => {
    void requestIfAllowed();
  }, [requestIfAllowed]);
  // Only from where the person really is. A guess would be shown as a fact.
  const distanceKm = geo.loc && station ? haversineKm(geo.loc, station) : null;

  const openDialog = (name: DialogName) => {
    // On a phone it would lie over the dialog's buttons.
    setNoticeOpen(false);
    setDialog(name);
  };
  const show = (next: Notice) => {
    setNotice(next);
    setNoticeOpen(true);
  };

  // Starting and ending a session changes the free ports and the car's status.
  const refreshNumbers = () => {
    live.refresh();
    void refreshCars();
  };

  const stationName = station?.name ?? "";
  const session = useChargingSession({
    stationId,
    signedIn,
    // Also when it was started on another device. Never in the middle of something else.
    onStarted: () => {
      refreshNumbers();
      setDialog((current) =>
        current === null || current === "start" ? "charging" : current,
      );
    },
    onTarget: (percent) => {
      const text = t("notify.targetBody", { percent, station: stationName });
      showBrowserNotification(t("notify.targetTitle", { percent }), {
        body: text,
        tag: `charge-target-${stationId}`,
      });
      show({ severity: "success", text });
    },
    onEnded: (outcome) => {
      refreshNumbers();
      const completed = outcome === "completed";
      const text = completed
        ? t("notify.completeBody", { station: stationName })
        : t(`charging.title.${outcome ?? "unknown"}`);
      if (completed) {
        showBrowserNotification(t("notify.completeTitle"), {
          body: text,
          tag: `charge-complete-${stationId}`,
        });
      }
      // The charging dialog already shows how it went.
      if (dialog !== "charging") {
        show({ severity: completed ? "success" : "info", text });
      }
    },
  });
  const isChargingHere = session.session.status === "charging";

  if (data.problem) {
    return (
      <Unavailable
        problem={data.problem}
        onRetry={data.retry}
        onBack={() => navigate("/")}
      />
    );
  }

  const step = station
    ? nextStep({
        station,
        signedIn,
        checking: session.checking || carsLoading,
        charging: isChargingHere,
        cars,
        hasTicket: Boolean(session.session.ticket),
      })
    : "checking";

  // Leaves another dialog alone: starting to charge replaces the start dialog by the
  // charging one before the first has asked to be closed.
  const close = (name: DialogName) =>
    setDialog((current) => (current === name ? null : current));

  /** False, after signing out, when the session has run out in the meantime. */
  const isSessionValid = () => {
    const { status, message } = checkSessionStatus();
    if (status === "valid") return true;
    clearAuthStorage({ setLogoutRedirect: false });
    dispatch(logout());
    setDialog(null);
    if (message) show({ severity: "warning", text: message });
    return false;
  };
  const openForDriver = (name: DialogName) => {
    if (isSessionValid()) openDialog(name);
  };

  const handleAction = () => {
    switch (step) {
      case "login":
        detour("/login");
        break;
      case "addCar":
        detour("/profile/cars/new");
        break;
      case "offline":
      case "noFit":
        navigate("/");
        break;
      case "buy":
        openForDriver("ticket");
        break;
      case "start":
        openForDriver("start");
        break;
      case "viewCharging":
        // Covers a session that was started elsewhere, where nobody was asked yet.
        void requestNotificationPermission();
        openForDriver("charging");
        break;
    }
  };

  const handleShare = async () => {
    if (!station) return;
    if (!navigator.share) {
      openDialog("share");
      return;
    }
    try {
      await navigator.share(getSharePayload(station));
    } catch (error) {
      // Closing the share menu ends up here too, and needs no second one.
      if ((error as Error)?.name !== "AbortError") openDialog("share");
    }
  };

  const panel = station ? (
    <ChargePanel
      ref={panelRef}
      docked={!isWide}
      step={step}
      station={station}
      session={session.session}
      onAction={handleAction}
      onAnotherTicket={() => openForDriver("ticket")}
    />
  ) : null;

  return (
    <Box
      sx={{
        px: { xs: 2, md: 3 },
        pt: { xs: 2, md: 3 },
        // The docked panel must not cover the end of the page.
        pb: isWide ? 3 : `${panelHeight + 16}px`,
      }}
    >
      <Box
        sx={{
          maxWidth: 1200,
          mx: "auto",
          display: "grid",
          gap: 2,
          gridTemplateColumns: isWide
            ? "minmax(0, 1.6fr) minmax(300px, 1fr)"
            : "minmax(0, 1fr)",
          alignItems: "start",
        }}
      >
        <Stack spacing={2}>
          <StationOverviewSection
            station={station}
            // The station was only asked about once, when the page opened.
            isChargingHere={
              isChargingHere ||
              (session.checking && Boolean(station?.isChargingHere))
            }
            cars={cars}
            distanceKm={distanceKm}
            onOpenMaps={() => {
              if (!station) return;
              window.open(
                buildMapsUrl(station.lat, station.lng),
                "_blank",
                "noopener,noreferrer",
              );
            }}
            onShare={() => void handleShare()}
            onReserve={
              signedIn &&
              step !== "offline" &&
              step !== "noFit" &&
              station?.connectors.length
                ? () => openForDriver("reserve")
                : undefined
            }
            onReport={
              signedIn
                ? () => {
                    // Read again each time: people open the page at home and report
                    // at the station.
                    geo.request();
                    openForDriver("report");
                  }
                : undefined
            }
          />
          <ConnectorsSection station={station} live={live.live} cars={cars} />
          <AmenitiesSection station={station} />
          {isWide ? null : <PricingSection station={station} />}
          <Box ref={reviewsRef} sx={{ scrollMarginTop: "80px" }}>
            <ReviewsSection
              stationId={stationId}
              isAuthenticated={signedIn}
              currentUserId={userId}
              isAdmin={isAdmin}
              onReviewsChanged={data.refresh}
            />
          </Box>
        </Stack>

        {isWide ? (
          <Stack spacing={2} sx={{ position: "sticky", top: 80 }}>
            {panel ?? <Skeleton variant="rounded" height={150} />}
            <PricingSection station={station} />
          </Stack>
        ) : null}
      </Box>
      {isWide ? null : panel}

      {station ? (
        <>
          <PaymentDialog
            open={dialog === "ticket"}
            station={station}
            cars={cars}
            carId={carId}
            onCarChange={setChosenCarId}
            ticket={session.session.ticket}
            onClose={() => close("ticket")}
            onBuy={async (order) => {
              const result = await session.buy(order);
              if (result.ok) {
                show({ severity: "success", text: t("page.ticketReady") });
              }
              return result;
            }}
          />
          <StartChargingDialog
            open={dialog === "start"}
            cars={cars}
            carId={carId}
            onCarChange={setChosenCarId}
            connectors={station.connectors}
            ticket={session.session.ticket}
            onClose={() => close("start")}
            onStart={async (choice) => {
              // From this tap, so that the browser allows asking. Also without a
              // reminder: the end of the session is always announced.
              void requestNotificationPermission();
              const result = await session.start(choice);
              if (result.ok) {
                refreshNumbers();
                openDialog("charging");
              }
              return result;
            }}
          />
          <ReserveDialog
            open={dialog === "reserve"}
            station={station}
            cars={cars}
            carId={carId}
            onClose={() => close("reserve")}
            onConfirm={async (request) => {
              const result = await createReservation({
                stationId: station.id,
                ...request,
              });
              if (!result.ok) return { ok: false, error: result.error };
              show({ severity: "success", text: t("reserveDialog.confirmed") });
              return { ok: true };
            }}
          />
          <CheckInDialog
            open={dialog === "report"}
            connectorTypes={[
              ...new Set(station.connectors.map((connector) => connector.type)),
            ]}
            userLocation={geo.loc}
            locating={geo.loading}
            distanceKm={distanceKm}
            onRetryLocation={geo.request}
            onClose={() => close("report")}
            onSubmit={async (report) => {
              if (!geo.loc) return { ok: false };
              const result = await createStationCheckIn({
                stationId: station.id,
                ...report,
                ...geo.loc,
              });
              if (!result.ok) return { ok: false, error: result.error };
              show({ severity: "success", text: t("checkInDialog.thanks") });
              // It counts towards the trust score on this page.
              void data.refresh();
              return { ok: true };
            }}
          />
          <ShareDialog
            open={dialog === "share"}
            station={station}
            onClose={() => close("share")}
          />
        </>
      ) : null}
      <ChargingDialog
        open={dialog === "charging"}
        session={session.session}
        stale={session.stale}
        onClose={() => close("charging")}
        onStop={async () => {
          if (!isSessionValid()) return { ok: true };
          const result = await session.stop();
          if (result.ok) refreshNumbers();
          return result;
        }}
        onReview={() => {
          close("charging");
          reviewsRef.current?.scrollIntoView({ behavior: "smooth" });
        }}
      />

      <Snackbar
        // A new message starts its own countdown.
        key={notice?.text}
        open={noticeOpen}
        autoHideDuration={6000}
        onClose={(_event, reason) => {
          if (reason !== "clickaway") setNoticeOpen(false);
        }}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
        sx={isWide ? undefined : { bottom: `${panelHeight + 12}px !important` }}
      >
        <Alert
          severity={notice?.severity}
          variant="filled"
          onClose={() => setNoticeOpen(false)}
          sx={{ borderRadius: 3 }}
        >
          {notice?.text}
        </Alert>
      </Snackbar>
    </Box>
  );
}

function Unavailable({
  problem,
  onRetry,
  onBack,
}: {
  problem: "notFound" | "loadFailed";
  onRetry: () => void;
  onBack: () => void;
}): ReactNode {
  const { t } = useTranslation("stationDetail");
  return (
    <Box sx={{ px: { xs: 2, md: 3 }, py: { xs: 2, md: 3 } }}>
      <Card
        variant="outlined"
        sx={{
          maxWidth: 560,
          mx: "auto",
          p: { xs: 2.25, sm: 3 },
          borderRadius: 4,
          borderColor: UI.border2,
          backgroundColor: UI.surface,
          boxShadow: UI.shadow,
        }}
      >
        <Stack spacing={1.5}>
          <Typography
            component="h1"
            sx={{ fontSize: 22, fontWeight: 900, color: UI.text }}
          >
            {t(`page.${problem}Title`)}
          </Typography>
          <Typography sx={{ color: UI.text2 }}>{t(`page.${problem}`)}</Typography>
          <Stack direction="row" spacing={1} sx={{ pt: 0.5 }}>
            {problem === "loadFailed" ? (
              <Button variant="contained" onClick={onRetry}>
                {t("page.retry")}
              </Button>
            ) : null}
            <Button variant="outlined" onClick={onBack}>
              {t("page.backToMap")}
            </Button>
          </Stack>
        </Stack>
      </Card>
    </Box>
  );
}
