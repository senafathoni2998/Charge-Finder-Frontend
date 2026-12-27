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
import { carFits } from "../../../utils/cars";
import { formatCurrency } from "../../../utils/distance";
import { kwhToFull, pickConnector, speedsFor } from "../chargingOptions";
import {
  getPaymentMethods,
  MAX_TICKET_KWH,
  MIN_TICKET_KWH,
  TICKET_KWH,
} from "../constants";
import type { Result } from "../hooks/useChargingSession";
import { useTicketQuote } from "../hooks/useTicketQuote";
import type { Station, Ticket } from "../types";
import { formatAmount, formatKwh, parseAmount } from "../utils";
import ChoiceList from "./ChoiceList";

export type TicketOrder = {
  connectorType?: ConnectorType;
  chargingSpeed: ChargingSpeed;
  ticketKwh: number;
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
  const [payment] = getPaymentMethods(t);

  const fittingCars = cars.filter((car) => carFits(car, station.connectors));
  const car =
    fittingCars.find((item) => item.id === carId) ?? fittingCars[0] ?? null;
  const carTypes = car?.connectorTypes ?? [];
  const toFull = kwhToFull(car);

  // Until something is typed the amount follows the selected car.
  const [typed, setTyped] = useState<string | null>(
    ticket?.kwh ? formatAmount(ticket.kwh) : null,
  );
  const amountText = typed ?? formatAmount(toFull ?? TICKET_KWH);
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
    retry,
  } = useTicketQuote({
    stationId: station.id,
    ticketKwh: valid ? kwh : 0,
    chargingSpeed: speed,
  });

  const [problem, setProblem] = useState<string | null>(null);

  const handleBuy = async () => {
    onBusy(true);
    setProblem(null);
    const result = await onBuy({
      connectorType: pickConnector(station.connectors, carTypes, speed),
      chargingSpeed: speed,
      ticketKwh: kwh,
    });
    onBusy(false);
    if (result.ok) onClose();
    else setProblem(result.error ?? t("page.couldNotBuy"));
  };

  const listedRates = {
    NORMAL: station.pricing.perKwh,
    FAST: station.pricing.fastPerKwh,
    ULTRA_FAST: station.pricing.ultraFastPerKwh,
  };
  const formatRate = (rate: number, currency: string) =>
    t("ticketDialog.rate", { rate: formatCurrency(currency, rate) });

  // Nobody needs a quick button for more than the battery takes.
  const quickAmounts = QUICK_AMOUNTS.filter(
    (amount) => toFull === null || amount < toFull,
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
              {toFull === null ? null : (
                <QuickAmount
                  label={`${t("ticketDialog.untilFull")}, ${formatKwh(toFull)}`}
                  selected={kwh === toFull}
                  onClick={() => setTyped(formatAmount(toFull))}
                />
              )}
            </Stack>
            <TextField
              fullWidth
              size="small"
              label={t("ticketDialog.amountLabel")}
              value={amountText}
              onChange={(event) => setTyped(event.target.value)}
              error={!valid}
              // Room for the label, which sits on top of the border.
              sx={{ mt: 0.5 }}
              helperText={
                !valid
                  ? t("ticketDialog.amountInvalid", {
                      min: formatAmount(MIN_TICKET_KWH),
                      max: MAX_TICKET_KWH,
                    })
                  : car?.batteryPercent != null
                    ? t("ticketDialog.battery", { percent: car.batteryPercent })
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
          {/* As high as a price with its rate, or the dialog would jump each time
              the amount changes and the price is worked out again. */}
          <Stack role="status" sx={{ alignItems: "flex-end", minHeight: 53 }}>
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
        {problem ? (
          <Alert severity="error" sx={{ borderRadius: 3 }}>
            {problem}
          </Alert>
        ) : null}

        <Typography variant="caption" sx={{ color: UI.text2 }}>
          {ticket ? `${t("ticketDialog.replacesCurrent")} ` : null}
          {payment.helper}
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
          {busy
            ? t("ticketDialog.buying")
            : t("ticketDialog.buy")}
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
