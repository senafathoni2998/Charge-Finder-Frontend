import type { ReactNode, Ref } from "react";
import {
  Box,
  Button,
  Card,
  CircularProgress,
  LinearProgress,
  Stack,
  Typography,
} from "@mui/material";
import ElectricBoltIcon from "@mui/icons-material/ElectricBolt";
import { useTranslation } from "react-i18next";
import { UI } from "../../../theme/theme";
import { formatCurrency, stationPorts } from "../../../utils/distance";
import { formatKwh } from "../../../utils/energy";
import { formatClock } from "../../../utils/time";
import { stationPrice } from "../../MainPage/utils";
import type { ChargingSession } from "../chargingSession";
import type { NextStep } from "../nextStep";
import type { Station, Ticket } from "../types";

type ChargePanelProps = {
  step: NextStep;
  station: Station;
  session: ChargingSession;
  /** On phones it stays at the bottom of the screen instead of in the page. */
  docked: boolean;
  onAction: () => void;
  onAnotherTicket: () => void;
  onCancelTicket: () => void;
  /** Something more to do while waiting. */
  children?: ReactNode;
  ref?: Ref<HTMLElement>;
};

// Steps where the button is shown but cannot be used yet.
const WAITING: NextStep[] = ["checking", "chargingElsewhere", "wait"];
const CHARGING: NextStep[] = ["viewCharging", "chargingElsewhere", "wait", "start"];

/** Where the driver is in getting their car charged here, and the one next thing to do. */
export default function ChargePanel({
  step,
  station,
  session,
  docked,
  onAction,
  onAnotherTicket,
  onCancelTicket,
  children,
  ref,
}: ChargePanelProps) {
  const { t } = useTranslation("stationDetail");
  const { ticket } = session;
  const price = stationPrice(station.pricing);
  const isFull = stationPorts(station.connectors).free === 0;

  const hint = {
    checking: null,
    viewCharging: null,
    login: null,
    start: null,
    offline: !ticket
      ? "offline"
      : ticket.payment?.isPaid === false
        ? "offlineUnpaid"
        : "offlineWithTicket",
    addCar: "addCar",
    noFit: "noFit",
    buy: isFull ? "buyFull" : null,
    pay: ticket?.payment?.expiresAt ? "pay" : null,
    chargingElsewhere: "chargingElsewhere",
    wait: "wait",
  }[step];

  const summary =
    step === "viewCharging" ? (
      <ChargingSummary session={session} />
    ) : ticket ? (
      <TicketSummary
        ticket={ticket}
        // The server sells no other while there is one that was paid.
        onAnother={
          step === "offline" || ticket.payment?.isPaid ? undefined : onAnotherTicket
        }
        onCancel={ticket.payment ? onCancelTicket : undefined}
      />
    ) : price ? (
      <Typography sx={{ fontWeight: 800, color: UI.text, flexShrink: 0 }}>
        {price}
      </Typography>
    ) : null;

  const button = (
    <Button
      variant="contained"
      size="large"
      sx={{ flex: "1 0 auto", whiteSpace: "nowrap" }}
      disabled={WAITING.includes(step)}
      onClick={onAction}
      startIcon={
        step === "checking" ? (
          <CircularProgress size={18} color="inherit" />
        ) : CHARGING.includes(step) ? (
          <ElectricBoltIcon />
        ) : undefined
      }
    >
      {t(`chargePanel.actions.${step}`)}
    </Button>
  );

  const hintText = hint ? (
    <Typography role="status" variant="body2" sx={{ color: UI.text2 }}>
      {t(`chargePanel.hints.${hint}`, {
        time: formatClock(ticket?.payment?.expiresAt),
      })}
    </Typography>
  ) : null;

  if (!docked) {
    return (
      <Card
        ref={ref as Ref<HTMLDivElement>}
        component="section"
        variant="outlined"
        aria-label={t("chargePanel.title")}
        sx={{
          p: 2.25,
          borderRadius: 4,
          borderColor: UI.border2,
          backgroundColor: UI.surface,
          boxShadow: UI.shadow,
        }}
      >
        <Stack spacing={1.5}>
          <Typography component="h2" sx={{ fontWeight: 950, color: UI.text }}>
            {t("chargePanel.title")}
          </Typography>
          {summary}
          <Box sx={{ display: "flex" }}>{button}</Box>
          {hintText}
          {children}
        </Stack>
      </Card>
    );
  }

  // The price alone fits next to the button; a ticket or a running session does not.
  const inline = !ticket && step !== "viewCharging";
  return (
    <Box
      ref={ref}
      component="section"
      aria-label={t("chargePanel.title")}
      sx={{
        position: "fixed",
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: "appBar",
        px: 2,
        pt: 1.5,
        pb: "calc(12px + env(safe-area-inset-bottom))",
        // On a phone held sideways there would be nothing left of the page.
        maxHeight: "60dvh",
        overflowY: "auto",
        borderTop: `1px solid ${UI.border}`,
        backgroundColor: "rgba(255,255,255,0.94)",
        backdropFilter: "blur(10px)",
        boxShadow: "0 -10px 24px rgba(10,10,16,0.08)",
      }}
    >
      <Stack spacing={1}>
        {hintText}
        {children}
        <Stack
          direction={inline ? "row" : "column"}
          useFlexGap
          sx={{
            columnGap: 2,
            rowGap: 1,
            alignItems: inline ? "center" : "stretch",
            // Below the price when the label is too long to fit beside it.
            flexWrap: inline ? "wrap" : "nowrap",
          }}
        >
          {summary}
          {button}
        </Stack>
      </Stack>
    </Box>
  );
}

function TicketSummary({
  ticket,
  onAnother,
  onCancel,
}: {
  ticket: Ticket;
  onAnother?: () => void;
  onCancel?: () => void;
}) {
  const { t } = useTranslation("stationDetail");
  const details = [
    ticket.kwh === null
      ? t("chargePanel.ticketOnly")
      : t("chargePanel.ticket", { kwh: formatKwh(ticket.kwh) }),
    ticket.speed && t(`speeds.${ticket.speed}`),
  ].filter(Boolean);

  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography sx={{ fontWeight: 800, color: UI.text }}>
          {details.join(", ")}
        </Typography>
        {ticket.amountIdr === null ? null : (
          <Typography variant="body2" sx={{ color: UI.text2 }}>
            {[
              formatCurrency("IDR", ticket.amountIdr),
              ticket.payment &&
                t(ticket.payment.isPaid ? "chargePanel.paid" : "chargePanel.unpaid"),
            ]
              .filter(Boolean)
              .join(", ")}
          </Typography>
        )}
      </Box>
      <Stack sx={{ alignItems: "flex-end", flexShrink: 0 }}>
        {onAnother ? (
          <Button size="small" onClick={onAnother}>
            {t("chargePanel.anotherTicket")}
          </Button>
        ) : null}
        {onCancel ? (
          <Button size="small" color="error" onClick={onCancel}>
            {t("chargePanel.cancelTicket")}
          </Button>
        ) : null}
      </Stack>
    </Stack>
  );
}

function ChargingSummary({ session }: { session: ChargingSession }) {
  const { t } = useTranslation("stationDetail");
  const { batteryPercent, progress, remainingMinutes } = session;
  return (
    <Stack spacing={0.75}>
      <Stack
        direction="row"
        spacing={1}
        sx={{ justifyContent: "space-between", alignItems: "baseline" }}
      >
        <Typography sx={{ fontWeight: 800, color: UI.text }}>
          {batteryPercent === null
            ? t("charging.title.charging")
            : t("charging.battery", { percent: batteryPercent })}
        </Typography>
        {remainingMinutes ? (
          <Typography variant="body2" sx={{ color: UI.text2 }}>
            {t("charging.remaining", { count: remainingMinutes })}
          </Typography>
        ) : null}
      </Stack>
      <LinearProgress
        variant="determinate"
        value={progress}
        aria-label={t("charging.progress")}
        sx={{
          height: 8,
          borderRadius: 999,
          backgroundColor: "rgba(10,10,16,0.08)",
          "& .MuiLinearProgress-bar": {
            borderRadius: 999,
            background: UI.brandGradStrong,
          },
        }}
      />
    </Stack>
  );
}
