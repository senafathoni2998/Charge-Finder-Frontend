import { useCallback, useEffect, useRef, useState } from "react";
import {
  Box,
  Button,
  IconButton,
  Skeleton,
  Stack,
  Typography,
} from "@mui/material";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import { useTranslation } from "react-i18next";
import {
  fetchChargingMonth,
  type ChargingHistoryEntry,
} from "../../../api/chargingHistory";
import { useAppSelector } from "../../../app/hooks";
import {
  LoadError,
  LongList,
  SectionCard,
  StationLink,
  Tag,
} from "../../../components";
import { useRequest } from "../../../hooks/useRequest";
import { ROW_SX, UI } from "../../../theme/theme";
import { isCarCharging } from "../../../utils/cars";
import { formatCurrency } from "../../../utils/distance";
import { formatKwh } from "../../../utils/energy";
import { receiptOf } from "../../../utils/receipt";
import { formatMonth, formatSlot } from "../../../utils/time";
import ReceiptDialog from "./ReceiptDialog";

/** The first moment of the month this is in, or of one before or after it. */
const monthOf = (date: Date, further = 0) =>
  new Date(date.getFullYear(), date.getMonth() + further, 1);

/** Where the driver charged and what that came to, a month at a time. */
export default function ChargingHistoryCard() {
  const { t } = useTranslation("profile");
  const [month, setMonth] = useState(() => monthOf(new Date()));

  return (
    <SectionCard
      title={t("history.title")}
      subtitle={t("history.simulated")}
    >
      <Stack
        direction="row"
        sx={{ alignItems: "center", justifyContent: "space-between" }}
      >
        <IconButton
          aria-label={t("history.previousMonth")}
          onClick={() => setMonth(monthOf(month, -1))}
        >
          <ChevronLeftIcon />
        </IconButton>
        <Typography
          aria-live="polite"
          sx={{ fontWeight: 800, color: UI.text }}
        >
          {formatMonth(month)}
        </Typography>
        <IconButton
          aria-label={t("history.nextMonth")}
          disabled={month >= monthOf(new Date())}
          onClick={() => setMonth(monthOf(month, 1))}
        >
          <ChevronRightIcon />
        </IconButton>
      </Stack>
      {/* Starts over for each month, so that one never shows what another had. */}
      <Month key={month.getTime()} month={month} />
    </SectionCard>
  );
}

function Month({ month }: { month: Date }) {
  const { t } = useTranslation("profile");
  const { result, reload } = useRequest(
    useCallback(
      (signal?: AbortSignal) => fetchChargingMonth(month, signal),
      [month],
    ),
  );
  const charging = useAppSelector(({ auth }) => auth.cars.some(isCarCharging));
  const wasCharging = useRef(charging);
  useEffect(() => {
    // The session that is over now belongs in here.
    if (wasCharging.current && !charging) void reload();
    wasCharging.current = charging;
  }, [charging, reload]);
  // Kept while the receipt closes, or it would be empty for as long as that takes.
  const [chosen, setChosen] = useState<ChargingHistoryEntry | null>(null);
  const [open, setOpen] = useState(false);

  if (!result) {
    return <Skeleton variant="rounded" height={104} sx={{ borderRadius: 3 }} />;
  }
  if (!result.ok) {
    return (
      <LoadError message={result.error ?? ""} onRetry={() => void reload()} />
    );
  }

  const { history, total } = result;
  if (!history.length) {
    return (
      <Typography variant="body2" sx={{ color: UI.text2 }}>
        {t("history.empty", { month: formatMonth(month) })}
      </Typography>
    );
  }

  const notes = [
    total.unpriced > 0 && t("history.unpriced", { count: total.unpriced }),
    total.sessions > history.length &&
      t("history.latest", { shown: history.length }),
  ].filter(Boolean);

  return (
    <>
      <Box>
        {total.unpriced < total.sessions ? (
          <>
            <Typography sx={{ fontSize: 22, fontWeight: 900, color: UI.text }}>
              {formatCurrency("IDR", total.amountIdr)}
            </Typography>
            <Typography variant="body2" sx={{ color: UI.text2 }}>
              {t("history.sum", {
                count: total.sessions,
                energy: formatKwh(total.deliveredKwh),
              })}
            </Typography>
          </>
        ) : null}
        {notes.map((note) => (
          <Typography
            key={note as string}
            variant="body2"
            sx={{ color: UI.text2 }}
          >
            {note}
          </Typography>
        ))}
      </Box>
      <LongList
        items={history.map((entry) => ({ ...entry, id: entry._id }))}
        rowSx={{ ...ROW_SX, "& + &": { mt: 1 } }}
      >
        {(entry) => (
          <Session
            entry={entry}
            onReceipt={() => {
              setChosen(entry);
              setOpen(true);
            }}
          />
        )}
      </LongList>
      {chosen ? (
        <ReceiptDialog
          session={chosen}
          open={open}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function Session({
  entry,
  onReceipt,
}: {
  entry: ChargingHistoryEntry;
  onReceipt: () => void;
}) {
  const { t } = useTranslation("profile");
  const receipt = receiptOf(entry);
  const station = entry.stationName || t("history.session");
  const when = formatSlot(entry.endedAt);
  const what = [
    entry.deliveredKwh == null ? null : formatKwh(entry.deliveredKwh),
    receipt && formatCurrency("IDR", receipt.amountIdr),
  ];
  const { startingBatteryPercent: from, batteryPercentage: to } = entry;
  const battery =
    to == null
      ? null
      : from == null || from === to
        ? t("history.battery", { percent: to })
        : t("history.batteryChange", { from, to });

  return (
    <>
      <Stack
        direction="row"
        spacing={1}
        sx={{ alignItems: "flex-start", justifyContent: "space-between" }}
      >
        <StationLink id={entry.station} name={station} />
        {entry.outcome === "CANCELLED" ? (
          <Tag label={t("history.outcome.cancelled")} />
        ) : (
          <Tag tone="good" label={t("history.outcome.completed")} />
        )}
      </Stack>
      <Typography sx={{ color: UI.text, mt: 0.25 }}>
        {when || t("history.unknownTime")}
      </Typography>
      {[
        [entry.vehicleName, entry.connectorType].filter(Boolean).join(", "),
        battery,
      ].map((line) =>
        line ? (
          <Typography
            key={line}
            variant="body2"
            sx={{ color: UI.text2, mt: 0.25 }}
          >
            {line}
          </Typography>
        ) : null,
      )}
      <Stack
        direction="row"
        spacing={1}
        sx={{ alignItems: "center", justifyContent: "space-between", mt: 0.5 }}
      >
        <Typography variant="body2" sx={{ fontWeight: 800, color: UI.text }}>
          {what.filter(Boolean).join(", ")}
        </Typography>
        {receipt ? (
          <Button
            size="small"
            aria-label={[t("history.receipt"), station, when]
              .filter(Boolean)
              .join(", ")}
            onClick={onReceipt}
          >
            {t("history.receipt")}
          </Button>
        ) : null}
      </Stack>
    </>
  );
}
