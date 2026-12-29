import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Link,
  Skeleton,
  Stack,
  Typography,
} from "@mui/material";
import { Link as RouterLink } from "react-router";
import { useTranslation } from "react-i18next";
import {
  cancelReservation,
  fetchMyReservations,
  type Reservation,
} from "../../../api/reservations";
import {
  ConfirmDialog,
  LoadError,
  SectionCard,
  StationLink,
  Tag,
} from "../../../components";
import { useRequest } from "../../../hooks/useRequest";
import { ROW_SX, UI } from "../../../theme/theme";
import { formatSlot } from "../../../utils/time";

const isUpcoming = (reservation: Reservation) =>
  reservation.effectiveStatus === "ACTIVE" && !reservation.isPast;

/** Its station was deleted, which somebody who counts on it needs to know. */
const isGone = (reservation: Reservation) =>
  !reservation.isPast && !reservation.station?.id;

const isAhead = (reservation: Reservation) =>
  isUpcoming(reservation) || isGone(reservation);

const byStart = (a: Reservation, b: Reservation) =>
  Date.parse(a.startTime ?? "") - Date.parse(b.startTime ?? "");

/**
 * The driver's reservations.
 *
 * Says that a reservation does not hold a port, because it does not: the backend
 * counts reservations against the connector's total ports and never looks at the
 * free ones. The person who would find out is standing at a full charger.
 */
export default function ReservationsCard() {
  const { t } = useTranslation("profile");
  const { result, reload } = useRequest(fetchMyReservations);
  const [showPast, setShowPast] = useState(false);
  // The reservation in question. Stays while the dialog closes.
  const [chosen, setChosen] = useState<Reservation | null>(null);
  const [asking, setAsking] = useState(false);

  const all = result?.reservations ?? [];
  const upcoming = all.filter(isAhead).sort(byStart);
  const past = all.filter((reservation) => !isAhead(reservation));

  const stationName = (reservation: Reservation) =>
    reservation.station?.name || t("reservations.unknownStation");
  const slot = (reservation: Reservation) =>
    formatSlot(reservation.startTime, reservation.endTime) ||
    t("reservations.unknownTime");

  const handleCancel = async (): Promise<string | null> => {
    if (!chosen?.id) return null;
    const answer = await cancelReservation(chosen.id);
    if (!answer.ok) return answer.error ?? null;
    // So that it moves to the ones that are over.
    await reload();
    return null;
  };

  const row = (reservation: Reservation) => (
    <Box
      component="li"
      key={reservation.id}
      sx={{ ...ROW_SX, listStyle: "none" }}
    >
      <Stack
        direction="row"
        spacing={1}
        sx={{ alignItems: "flex-start", justifyContent: "space-between" }}
      >
        <StationLink
          id={reservation.station?.id}
          name={stationName(reservation)}
        />
        {isUpcoming(reservation) ? null : (
          <Tag
            label={t(
              `reservations.status.${reservation.effectiveStatus.toLowerCase()}`,
            )}
          />
        )}
      </Stack>
      <Typography sx={{ color: UI.text, mt: 0.25 }}>
        {slot(reservation)}
      </Typography>
      <Typography variant="body2" sx={{ color: UI.text2, mt: 0.25 }}>
        {[reservation.connectorType, reservation.vehicle?.name]
          .filter(Boolean)
          .join(", ")}
      </Typography>
      {isGone(reservation) ||
      (isUpcoming(reservation) && reservation.station?.status === "OFFLINE") ? (
        <Alert severity="warning" sx={{ borderRadius: 3, mt: 1.25 }}>
          {t(isGone(reservation) ? "reservations.gone" : "reservations.offline")}
        </Alert>
      ) : null}
      {isUpcoming(reservation) ? (
        <Button
          size="small"
          variant="outlined"
          onClick={() => {
            setChosen(reservation);
            setAsking(true);
          }}
          sx={{ mt: 1.25, minHeight: 36 }}
        >
          {t("reservations.cancel")}
        </Button>
      ) : null}
    </Box>
  );

  return (
    <SectionCard title={t("reservations.title")}>
      {!result ? (
        <Skeleton variant="rounded" height={104} sx={{ borderRadius: 3 }} />
      ) : !result.ok ? (
        <LoadError message={result.error ?? ""} onRetry={() => void reload()} />
      ) : (
        <>
          {upcoming.length ? (
            <>
              <Stack component="ul" spacing={1} sx={{ m: 0, p: 0 }}>
                {upcoming.map(row)}
              </Stack>
              <Typography variant="body2" sx={{ color: UI.text2 }}>
                {t("reservations.notGuaranteed")}
              </Typography>
            </>
          ) : (
            <Typography variant="body2" sx={{ color: UI.text2 }}>
              {t("reservations.empty")}{" "}
              <Link
                component={RouterLink}
                to="/?samples=1"
                sx={{ fontWeight: 700 }}
              >
                {t("reservations.samples")}
              </Link>
            </Typography>
          )}

          {past.length ? (
            <Box>
              <Button
                size="small"
                aria-expanded={showPast}
                onClick={() => setShowPast((shown) => !shown)}
                sx={{ minHeight: 36, ml: "-5px" }}
              >
                {showPast
                  ? t("reservations.hidePast")
                  : t("reservations.showPast", { count: past.length })}
              </Button>
            </Box>
          ) : null}
          {showPast ? (
            <Stack component="ul" spacing={1} sx={{ m: 0, p: 0 }}>
              {past.map(row)}
            </Stack>
          ) : null}
        </>
      )}

      <ConfirmDialog
        open={asking}
        title={t("reservations.cancelTitle")}
        message={
          chosen ? (
            <>
              <strong>{stationName(chosen)}</strong>
              <br />
              <span>{slot(chosen)}</span>
            </>
          ) : null
        }
        confirmLabel={t("reservations.cancel")}
        cancelLabel={t("reservations.keep")}
        onConfirm={handleCancel}
        onClose={() => setAsking(false)}
      />
    </SectionCard>
  );
}
