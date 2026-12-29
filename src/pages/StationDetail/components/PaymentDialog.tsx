import { useState } from "react";
import {
  Alert,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  InputAdornment,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import type { BusyProps } from "../../../components";
import type { UserCar } from "../../../features/auth/authSlice";
import type { ChargingSpeed, ConnectorType } from "../../../models/model";
import { UI } from "../../../theme/theme";
import { batteryLevel, carFits, isBatteryRecent } from "../../../utils/cars";
import { formatCurrency } from "../../../utils/distance";
import { formatAmount, formatKwh, parseAmount } from "../../../utils/energy";
import { kwhToFull, pickConnector, speedsFor } from "../chargingOptions";
import {
  MAX_TICKET_KWH,
  MIN_TICKET_KWH,
  TICKET_KWH,
} from "../constants";
import type { Result } from "../hooks/useChargingSession";
import { useTicketQuote } from "../hooks/useTicketQuote";
import type { Station, Ticket } from "../types";
import ChoiceList from "./ChoiceList";

export type TicketOrder = {
  connectorType?: ConnectorType;
  chargingSpeed: ChargingSpeed;
  ticketKwh: number;
  /** The price that was on screen. The server does not sell at another one. */
  expectedAmountIdr: number;
};

type PaymentDialogProps = {
  open: boolean;
  station: Station;
  cars: UserCar[];
  carId: string | null;
  onCarChange: (carId: string) => void;
  /** The ticket being changed, if there is one already. */
  ticket: Ticket | null;
  onClose: () => void;
  onBuy: (order: TicketOrder) => Promise<Result>;
};

const QUICK_AMOUNTS = [10, 20];

/** Buys a charging ticket: how much, how fast, and what that costs. */
export default function PaymentDialog(props: PaymentDialogProps) {
  const [busy, setBusy] = useState(false);
  const { t } = useTranslation("stationDetail");
  return (
    <Dialog
      open={props.open}
      // Closed too soon, nobody sees how it went.
      onClose={busy ? undefined : props.onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby="ticket-dialog-title"
    >
      <DialogTitle id="ticket-dialog-title">
        {t(props.ticket ? "ticketDialog.titleAnother" : "ticketDialog.titleBuy")}
      </DialogTitle>
      {props.open ? (
        <PaymentDialogBody {...props} busy={busy} onBusy={setBusy} />
      ) : null}
    </Dialog>
  );
}

function PaymentDialogBody({
  station,
  cars,
  carId,
  onCarChange,
  ticket,
  onClose,
  onBuy,
  busy,
  onBusy,
}: PaymentDialogProps & BusyProps) {
  const { t } = useTranslation("stationDetail");

  const fittingCars = cars.filter((car) => carFits(car, station.connectors));
  const car =
    fittingCars.find((item) => item.id === carId) ?? fittingCars[0] ?? null;
  const carTypes = car?.connectorTypes ?? [];
  // What was in the battery hours ago says little about what fits now.
  const toFull = kwhToFull(car && isBatteryRecent(car) ? car : null);
  const level = car && batteryLevel(car);

  // Until something is typed the amount follows the selected car.
  const [typed, setTyped] = useState<string | null>(
    ticket?.kwh ? formatAmount(ticket.kwh) : null,
  );
  // With a full battery the ticket is for later.
  const amountText = typed ?? formatAmount(toFull || TICKET_KWH);
  const kwh = parseAmount(amountText);
  const valid = kwh >= MIN_TICKET_KWH && kwh <= MAX_TICKET_KWH;

  const speeds = speedsFor(station.connectors, carTypes);
  const [chosenSpeed, setChosenSpeed] = useState<ChargingSpeed>(
    ticket?.speed ?? "NORMAL",
  );
  const speed = speeds.includes(chosenSpeed)
    ? chosenSpeed
    : (speeds[0] ?? "NORMAL");

  const {
    quote: price,
    loading: pricing,
    error,
    payable,
    retry,
  } = useTicketQuote({
    stationId: station.id,
    ticketKwh: valid ? kwh : 0,
    chargingSpeed: speed,
  });

  const [problem, setProblem] = useState<string | null>(null);

  const handleBuy = async () => {
    if (!price) return;
    onBusy(true);
    setProblem(null);
    const result = await onBuy({
      connectorType: pickConnector(station.connectors, carTypes, speed),
      chargingSpeed: speed,
      ticketKwh: kwh,
      expectedAmountIdr: price.amountIdr,
    });
    onBusy(false);
    if (result.ok) return onClose();
    setProblem(result.error ?? t("page.couldNotBuy"));
    // It can be that this is not the price any more.
    retry();
  };

  const listedRates = {
    NORMAL: station.pricing.perKwh,
    FAST: station.pricing.fastPerKwh,
    ULTRA_FAST: station.pricing.ultraFastPerKwh,
  };
  const listedFees = {
    NORMAL: 0,
    FAST: station.pricing.fastServiceFee,
    ULTRA_FAST: station.pricing.ultraFastServiceFee,
  };
  const formatRate = (rate: number, currency: string) =>
    t("ticketDialog.rate", { rate: formatCurrency(currency, rate) });

  // Nobody needs a quick button for more than the battery takes.
  const quickAmounts = QUICK_AMOUNTS.filter(
    (amount) => !toFull || amount < toFull,
  );

  return (
    <>
      <DialogContent>
        <Stack spacing={2.5}>
          {fittingCars.length > 1 && car ? (
            <TextField
              select
              fullWidth
              label={t("ticketDialog.car")}
              value={car.id}
              onChange={(event) => onCarChange(event.target.value)}
              sx={{ mt: 1 }}
            >
              {fittingCars.map((item) => (
                <MenuItem key={item.id} value={item.id}>
                  {item.name}
                </MenuItem>
              ))}
            </TextField>
          ) : null}

          <Stack spacing={1.25} useFlexGap>
            <Typography
              variant="body2"
              sx={{ fontWeight: 800, color: UI.text }}
            >
              {t("ticketDialog.amount")}
            </Typography>
            <Stack
              direction="row"
              spacing={1}
              useFlexGap
              sx={{ flexWrap: "wrap" }}
            >
              {quickAmounts.map((amount) => (
                <QuickAmount
                  key={amount}
                  label={formatKwh(amount)}
                  selected={kwh === amount}
                  onClick={() => setTyped(formatAmount(amount))}
                />
              ))}
              {toFull ? (
                <QuickAmount
                  label={`${t("ticketDialog.untilFull")}, ${formatKwh(toFull)}`}
                  selected={kwh === toFull}
                  onClick={() => setTyped(formatAmount(toFull))}
                />
              ) : null}
            </Stack>
            <TextField
              fullWidth
              size="small"
              label={t("ticketDialog.amountLabel")}
              value={amountText}
              onChange={(event) => setTyped(event.target.value)}
              // The server sells by the tenth: "1,15" becomes "1,2".
              onBlur={() => {
                if (typed !== null && valid) setTyped(formatAmount(kwh));
              }}
              error={!valid}
              // Room for the label, which sits on top of the border.
              sx={{ mt: 0.5 }}
              helperText={
                !valid
                  ? t("ticketDialog.amountInvalid", {
                      min: formatAmount(MIN_TICKET_KWH),
                      max: MAX_TICKET_KWH,
                    })
                  : toFull === 0
                    ? t("ticketDialog.full")
                    : toFull !== null && kwh > toFull
                      ? t("ticketDialog.tooMuch", { kwh: formatKwh(toFull) })
                      : level
                        ? t("ticketDialog.battery", { level })
                        : null
              }
              slotProps={{
                htmlInput: { inputMode: "decimal", autoComplete: "off" },
                input: {
                  endAdornment: (
                    <InputAdornment position="end">kWh</InputAdornment>
                  ),
                },
              }}
            />
          </Stack>

          <ChoiceList
            label={t("ticketDialog.speed")}
            value={speed}
            onChange={setChosenSpeed}
            choices={speeds.map((value) => {
              const rate = listedRates[value];
              return {
                value,
                label: t(`speeds.${value}`),
                detail: t(`ticketDialog.speedHints.${value}`),
                aside: rate
                  ? formatRate(rate, station.pricing.currency)
                  : undefined,
              };
            })}
          />
        </Stack>
      </DialogContent>

      {/* Outside the scrolling part, so what it costs is always in view. */}
      <Stack
        spacing={1}
        sx={{ px: 2.5, pt: 1.5, borderTop: `1px solid ${UI.border2}` }}
      >
        <Stack
          direction="row"
          spacing={1}
          sx={{ justifyContent: "space-between", alignItems: "baseline" }}
        >
          <Typography sx={{ fontWeight: 800, color: UI.text }}>
            {t("ticketDialog.total")}
          </Typography>
          {/* As high as a price with its rate, and its fee, or the dialog would jump
              each time the amount changes and the price is worked out again. */}
          <Stack
            role="status"
            sx={{ alignItems: "flex-end", minHeight: listedFees[speed] ? 73 : 53 }}
          >
            {price ? (
              <>
                <Typography
                  sx={{ fontSize: 22, fontWeight: 900, color: UI.text }}
                >
                  {formatCurrency("IDR", price.amountIdr)}
                </Typography>
                <Typography variant="caption" sx={{ color: UI.text2 }}>
                  {formatRate(price.pricePerKwhIdr, "IDR")}
                </Typography>
                {price.serviceFeeIdr > 0 ? (
                  <Typography variant="caption" sx={{ color: UI.text2 }}>
                    {t("ticketDialog.includesFee", {
                      fee: formatCurrency("IDR", price.serviceFeeIdr),
                    })}
                  </Typography>
                ) : null}
              </>
            ) : pricing ? (
              <Typography
                variant="body2"
                sx={{ color: UI.text2, lineHeight: "33px" }}
              >
                {t("ticketDialog.calculating")}
              </Typography>
            ) : null}
          </Stack>
        </Stack>

        {error !== null ? (
          <Alert
            severity="error"
            sx={{ borderRadius: 3 }}
            action={
              <Button color="inherit" size="small" onClick={retry}>
                {t("ticketDialog.retry")}
              </Button>
            }
          >
            {error || t("ticketDialog.priceFailed")}
          </Alert>
        ) : null}
        {/* Without a connection the price above says so already. */}
        {problem && error === null ? (
          <Alert severity="error" sx={{ borderRadius: 3 }}>
            {problem}
          </Alert>
        ) : null}

        <Typography variant="caption" sx={{ color: UI.text2 }}>
          {ticket ? `${t("ticketDialog.replacesCurrent")} ` : null}
          {payable === null
            ? null
            : t(`constants.payment.${payable ? "midtrans" : "simulated"}Helper`)}
        </Typography>
      </Stack>

      <DialogActions>
        <Button variant="outlined" onClick={onClose} disabled={busy}>
          {t("actions.cancel", { ns: "common" })}
        </Button>
        <Button
          variant="contained"
          onClick={() => void handleBuy()}
          disabled={!price || busy}
        >
          {t(
            payable
              ? busy
                ? "ticketDialog.toPayment"
                : "ticketDialog.pay"
              : busy
                ? "ticketDialog.buying"
                : "ticketDialog.buy",
          )}
        </Button>
      </DialogActions>
    </>
  );
}

function QuickAmount({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <Chip
      label={label}
      onClick={onClick}
      aria-pressed={selected}
      sx={{
        borderRadius: 999,
        fontWeight: 700,
        color: selected ? UI.brand : UI.text2,
        border: `1px solid ${selected ? "rgba(124,92,255,0.45)" : UI.border}`,
        backgroundColor: selected ? UI.brandTint : "transparent",
        "&:hover": { backgroundColor: UI.brandTint },
      }}
    />
  );
}
