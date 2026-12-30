import { useRef, useState, type ReactNode } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  Skeleton,
  Snackbar,
  Stack,
  Typography,
} from "@mui/material";
import { useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";

import { createReservation } from "../../api/reservations";
import { useAppSelector } from "../../app/hooks";
import { ConfirmDialog, NoticeBar, SEO } from "../../components";
import { useDetour } from "../../hooks/useDetour";
import { useElementHeight } from "../../hooks/useElementHeight";
import { UI } from "../../theme/theme";
import { formatCurrency } from "../../utils/distance";
import { goTo } from "../../utils/goTo";
import { showBrowserNotification } from "../../utils/notifications";
import { turnOnPush, type PushProgress, type PushState } from "../../utils/push";
import { isReal } from "../../utils/stations";
import { useOpenWay } from "../Route/hooks/useOpenWay";
import AmenitiesSection from "./components/AmenitiesSection";
import ChargePanel from "./components/ChargePanel";
import ChargingDialog from "./components/ChargingDialog";
import ConnectorsSection from "./components/ConnectorsSection";
import PaymentDialog from "./components/PaymentDialog";
import PortWatch from "./components/PortWatch";
import PricingSection from "./components/PricingSection";
import ReportDialog from "./components/ReportDialog";
import ReportsSection from "./components/ReportsSection";
import ReserveDialog from "./components/ReserveDialog";
import ReviewsSection from "./components/ReviewsSection";
import ShareDialog from "./components/ShareDialog";
import StartChargingDialog from "./components/StartChargingDialog";
import StationColumns from "./components/StationColumns";
import StationOverviewSection from "./components/StationOverviewSection";
import StationPhotos from "./components/StationPhotos";
import TestCardDialog from "./components/TestCardDialog";
import { useChargingSession } from "./hooks/useChargingSession";
import { useStationAvailability } from "./hooks/useStationAvailability";
import { useStationPage, type StationPageData } from "./hooks/useStationPage";
import { nextStep } from "./nextStep";
import RealStation from "./RealStation";
import type { Station } from "./types";
import { shareStation } from "./utils";

type DialogName =
  | "ticket"
  | "pay"
  | "cancelTicket"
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
  return <StationPage key={id} stationId={id} />;
}

function StationPage({ stationId }: { stationId: string | undefined }) {
  const navigate = useNavigate();
  const page = useStationPage(stationId);
  const { station, problem, retry } = page.data;

  if (problem) {
    return (
      <Unavailable
        problem={problem}
        onRetry={retry}
        onBack={() => navigate("/")}
      />
    );
  }
  // What only one kind of station has waits until it is known which kind this is.
  if (!station) return <Loading isWide={page.isWide} />;
  return isReal(station) ? (
    <RealStation station={station} page={page} />
  ) : (
    <SampleStation station={station} page={page} />
  );
}

/** The outline of the page. */
function Loading({ isWide }: { isWide: boolean }) {
  const rates = <PricingSection station={null} />;
  return (
    <Box sx={{ px: { xs: 2, md: 3 }, py: { xs: 2, md: 3 } }}>
      <StationColumns
        side={
          isWide ? (
            <>
              <Skeleton variant="rounded" height={150} />
              {rates}
            </>
          ) : null
        }
      >
        <StationOverviewSection station={null} />
        <ConnectorsSection station={null} live={false} cars={[]} />
        {isWide ? null : rates}
      </StationColumns>
    </Box>
  );
}

/** A station to try charging with: tickets, sessions, reservations and reviews. */
function SampleStation({
  station: loaded,
  page: { isWide, data, garage, reports, geo, distanceKm },
}: {
  station: Station;
  page: StationPageData;
}) {
  const { t } = useTranslation("stationDetail");
  const navigate = useNavigate();
  const openWay = useOpenWay();
  const detour = useDetour();
  const signedIn = useAppSelector((state) => state.auth.isAuthenticated);
  const userId = useAppSelector((state) => state.auth.userId);
  const isAdmin = useAppSelector((state) => state.auth.role === "admin");

  const [opened, setDialog] = useState<DialogName | null>(null);
  // Sharing is for everybody. The others close when the driver's session ends.
  const dialog = signedIn || opened === "share" ? opened : null;
  const [notice, setNotice] = useState<Notice | null>(null);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [push, setPush] = useState<PushProgress | PushState | null>(null);
  const [panelRef, panelHeight] = useElementHeight();
  const reviewsRef = useRef<HTMLDivElement>(null);

  const stationId = loaded.id;
  const live = useStationAvailability(stationId);
  const station: Station = live.connectors
    ? {
        ...loaded,
        connectors: live.connectors,
        status: live.status ?? loaded.status,
        lastUpdatedISO: live.lastUpdatedISO ?? loaded.lastUpdatedISO,
      }
    : loaded;

  const { cars, activeCar, loading: carsLoading, refresh: refreshCars } = garage;
  // For this visit only. It does not change the driver's active car.
  const [chosenCarId, setChosenCarId] = useState<string | null>(null);
  const carId = chosenCarId ?? activeCar?.id ?? null;

  const openDialog = (name: DialogName) => {
    // On a phone it would lie over the dialog's buttons.
    setNoticeOpen(false);
    setDialog(name);
  };
  const show = (next: Notice) => {
    setNotice(next);
    setNoticeOpen(true);
  };

  // Asked again each time, but what is on does not go back to "not yet" for a moment.
  const askForPush = () =>
    void turnOnPush((progress) =>
      setPush((now) => (now === "on" ? now : progress)),
    ).then(setPush);

  // Starting and ending a session changes the free ports and the car's status.
  const refreshNumbers = () => {
    live.refresh();
    void refreshCars();
  };

  const stationName = station.name;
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
      void showBrowserNotification(t("notify.targetTitle", { percent }), {
        body: text,
        tag: `charge-target-${stationId}`,
      });
      show({ severity: "success", text });
    },
    onUnpaid: () => show({ severity: "warning", text: t("cancelTicket.tooLate") }),
    onEnded: (outcome) => {
      refreshNumbers();
      const completed = outcome === "completed";
      const text = completed
        ? t("notify.completeBody", { station: stationName })
        : t(`charging.title.${outcome ?? "unknown"}`);
      if (completed) {
        void showBrowserNotification(t("notify.completeTitle"), {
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
  const { ticket } = session.session;
  const payAt = ticket?.payment?.isPaid === false ? ticket.payment.url : null;

  const step = nextStep({
    station,
    signedIn,
    checking: session.checking || carsLoading,
    charging: isChargingHere,
    cars,
    hasTicket: Boolean(ticket),
    unpaid: ticket?.payment?.isPaid === false,
  });

  // Leaves another dialog alone: starting to charge replaces the start dialog by the
  // charging one before the first has asked to be closed.
  const close = (name: DialogName) =>
    setDialog((current) => (current === name ? null : current));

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
        navigate("/?samples=1");
        break;
      case "buy":
        openDialog("ticket");
        break;
      case "pay":
        openDialog("pay");
        break;
      case "start":
        openDialog("start");
        break;
      case "viewCharging":
        // Covers a session that was started elsewhere, where nobody was asked yet.
        askForPush();
        openDialog("charging");
        break;
    }
  };

  const plugs = cars.find((car) => car.id === carId)?.connectorTypes ?? [];
  const isFullForThem =
    // Also at "start": that counts the plugs of every car.
    ["buy", "pay", "wait", "start"].includes(step) &&
    !station.connectors.some(
      ({ type, availablePorts = 0 }) =>
        availablePorts > 0 && (!plugs.length || plugs.includes(type)),
    );

  const panel = (
    <ChargePanel
      ref={panelRef}
      docked={!isWide}
      step={step}
      station={station}
      session={session.session}
      onAction={handleAction}
      onAnotherTicket={() => openDialog("ticket")}
      onCancelTicket={() => openDialog("cancelTicket")}
    >
      {isFullForThem ? <PortWatch stationId={stationId} carId={carId} /> : null}
    </ChargePanel>
  );

  return (
    <Box
      sx={{
        px: { xs: 2, md: 3 },
        pt: { xs: 2, md: 3 },
        // The docked panel must not cover the end of the page.
        pb: isWide ? 3 : `${panelHeight + 16}px`,
      }}
    >
      <StationColumns
        side={
          isWide ? (
            <>
              {panel}
              <PricingSection station={station} />
            </>
          ) : null
        }
      >
        {/* Somebody can also come here by a link that was shared. */}
        <NoticeBar action={{ label: t("mainPage:samples.leave"), to: "/" }}>
          {t("mainPage:samples.notice")}
        </NoticeBar>
        <StationOverviewSection
          station={station}
          // The station was only asked about once, when the page opened.
          isChargingHere={
            isChargingHere ||
            (session.checking && Boolean(station.isChargingHere))
          }
          cars={cars}
          distanceKm={distanceKm}
          onRoute={() => openWay(station)}
          onShare={() => void shareStation(station, () => openDialog("share"))}
          onReserve={
            signedIn &&
            step !== "offline" &&
            step !== "noFit" &&
            station.connectors.length
              ? () => openDialog("reserve")
              : undefined
          }
          onReport={
            signedIn
              ? () => {
                  // Read again each time: people open the page at home and report
                  // at the station.
                  geo.request();
                  openDialog("report");
                }
              : undefined
          }
        />
        <ConnectorsSection station={station} live={live.live} cars={cars} />
        <ReportsSection
          result={reports.result}
          onRetry={() => void reports.reload()}
        />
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
        {isAdmin ? (
          <StationPhotos
            station={station}
            onChanged={(pictures) => data.change({ pictures })}
            onStale={data.refresh}
          />
        ) : null}
      </StationColumns>
      {isWide ? null : panel}

      <SEO title={station.name} />
      <PaymentDialog
        open={dialog === "ticket"}
        station={station}
        cars={cars}
        carId={carId}
        onCarChange={setChosenCarId}
        ticket={ticket}
        onClose={() => close("ticket")}
        onBuy={async (order) => {
          const result = await session.buy(order);
          if (result.ok) {
            if (result.payAt) openDialog("pay");
            else show({ severity: "success", text: t("page.ticketReady") });
          }
          return result;
        }}
      />
      <TestCardDialog
        // Gone once it is paid, also when that was in another tab.
        open={dialog === "pay" && payAt !== null}
        onClose={() => close("pay")}
        onPay={() => {
          if (payAt) goTo(payAt);
        }}
      />
      <ConfirmDialog
        open={dialog === "cancelTicket"}
        title={t("cancelTicket.title")}
        message={
          ticket?.payment?.isPaid
            ? t("cancelTicket.paid", {
                amount: formatCurrency("IDR", ticket.amountIdr ?? 0),
              })
            : t("cancelTicket.unpaid")
        }
        cancelLabel={t("cancelTicket.keep")}
        confirmLabel={t("chargePanel.cancelTicket")}
        onConfirm={async () => {
          const result = await session.cancelTicket();
          if (!result.ok) return result.error ?? t("page.couldNotCancelTicket");
          show({
            severity: "success",
            text: t(`cancelTicket.done.${result.refund ?? "NONE"}`),
          });
        }}
        onClose={() => close("cancelTicket")}
      />
      <StartChargingDialog
        open={dialog === "start"}
        cars={cars}
        carId={carId}
        onCarChange={setChosenCarId}
        connectors={station.connectors}
        ticket={ticket}
        onClose={() => close("start")}
        onStart={async (choice) => {
          // From this tap, so that the browser allows asking. Also without a
          // reminder: the end of the session is always announced.
          askForPush();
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
      <ReportDialog
        open={dialog === "report"}
        station={station}
        geo={geo}
        distanceKm={distanceKm}
        onClose={() => close("report")}
        onSent={() => {
          show({ severity: "success", text: t("checkInDialog.thanks") });
          // It counts towards the trust score on this page.
          void data.refresh();
          void reports.reload();
        }}
      />
      <ShareDialog
        open={dialog === "share"}
        station={station}
        onClose={() => close("share")}
      />
      <ChargingDialog
        open={dialog === "charging"}
        session={session.session}
        stale={session.stale}
        push={push}
        onClose={() => close("charging")}
        onStop={async () => {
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
