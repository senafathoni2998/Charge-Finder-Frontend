import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Skeleton,
  Stack,
  Typography,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import i18n from "../../../i18n";
import { UI } from "../../../theme/theme";
import type { Reservation } from "../../../api/reservations";

type ReservationsCardProps = {
  reservations: Reservation[];
  loading?: boolean;
  error?: string | null;
  cancellingId?: string | null;
  onCancel?: (reservation: Reservation) => void;
};

const formatWindow = (
  startTime: string | null,
  endTime: string | null,
  unknown: string,
) => {
  if (!startTime) return unknown;
  const start = new Date(startTime);
  if (!Number.isFinite(start.getTime())) return unknown;

  const locale = i18n.language?.startsWith("id") ? "id-ID" : "en-US";
  const day = start.toLocaleDateString(locale, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const from = start.toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
  });

  const end = endTime ? new Date(endTime) : null;
  if (!end || !Number.isFinite(end.getTime())) return `${day} · ${from}`;

  const to = end.toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${day} · ${from}–${to}`;
};

const statusChipSx = (status: Reservation["effectiveStatus"]) => {
  if (status === "ACTIVE") {
    return { backgroundColor: "rgba(0,200,83,0.12)", color: "#1B7A48" };
  }
  if (status === "CANCELLED") {
    return { backgroundColor: "rgba(244,67,54,0.12)", color: "#B3261E" };
  }
  return { backgroundColor: "rgba(10,10,16,0.06)", color: UI.text2 };
};

/**
 * The user's reservations.
 *
 * Deliberately states that a reservation does not hold a port. The backend
 * counts capacity against the connector's total `ports` and never touches
 * `availablePorts`, which is what charging sessions decrement — so a 2-port
 * connector can carry two reservations and two walk-up sessions at the same
 * time. Presenting this as a guaranteed slot would be the app making a promise
 * it has no mechanism to keep, and the person who finds out is someone standing
 * at a full charger.
 */
export default function ReservationsCard({
  reservations,
  loading = false,
  error = null,
  cancellingId = null,
  onCancel,
}: ReservationsCardProps) {
  const { t } = useTranslation("profile");

  const upcoming = reservations.filter(
    (r) => r.effectiveStatus === "ACTIVE" && !r.isPast,
  );
  const past = reservations.filter(
    (r) => r.effectiveStatus !== "ACTIVE" || r.isPast,
  );

  const renderRow = (reservation: Reservation) => {
    const isUpcoming =
      reservation.effectiveStatus === "ACTIVE" && !reservation.isPast;

    return (
      <Box
        component="li"
        key={reservation.id ?? `${reservation.startTime}-${reservation.station?.id}`}
        sx={{
          p: 1.5,
          borderRadius: 2.5,
          border: `1px solid ${UI.border2}`,
          backgroundColor: UI.surface,
          listStyle: "none",
        }}
      >
        <Stack
          direction="row"
          sx={{ justifyContent: "space-between", alignItems: "flex-start" }}
          spacing={1}
        >
          <Stack spacing={0.25} sx={{ minWidth: 0 }}>
            <Typography sx={{ fontWeight: 800, color: UI.text }} noWrap>
              {reservation.station?.name ?? t("reservations.unknownStation")}
            </Typography>
            <Typography variant="body2" sx={{ color: UI.text2 }}>
              {formatWindow(
                reservation.startTime,
                reservation.endTime,
                t("reservations.unknownTime"),
              )}
            </Typography>
            {reservation.connectorType ? (
              <Typography variant="caption" sx={{ color: UI.text3 }}>
                {reservation.connectorType}
                {reservation.vehicle?.name ? ` · ${reservation.vehicle.name}` : ""}
              </Typography>
            ) : null}
          </Stack>

          <Stack spacing={0.75} sx={{ alignItems: "flex-end" }}>
            <Chip
              size="small"
              label={t(
                `reservations.status.${reservation.effectiveStatus.toLowerCase()}`,
              )}
              sx={{
                borderRadius: 999,
                fontWeight: 750,
                ...statusChipSx(reservation.effectiveStatus),
              }}
            />
            {isUpcoming && onCancel ? (
              <Button
                size="small"
                onClick={() => onCancel(reservation)}
                disabled={cancellingId === reservation.id}
                sx={{ textTransform: "none", px: 0 }}
              >
                {cancellingId === reservation.id
                  ? t("reservations.cancelling")
                  : t("reservations.cancel")}
              </Button>
            ) : null}
          </Stack>
        </Stack>
      </Box>
    );
  };

  return (
    <Card
      variant="outlined"
      sx={{ borderRadius: 4, borderColor: UI.border2, backgroundColor: UI.surface }}
    >
      <CardContent sx={{ p: 2.5 }}>
        <Stack spacing={1.5}>
          <Typography sx={{ fontWeight: 900, color: UI.text }}>
            {t("reservations.title")}
          </Typography>

          {loading ? (
            <Stack spacing={1} aria-busy="true" data-testid="reservations-loading">
              <Skeleton variant="rounded" height={72} />
              <Skeleton variant="rounded" height={72} />
            </Stack>
          ) : error ? (
            <Alert severity="error" sx={{ borderRadius: 2.5 }}>
              {error}
            </Alert>
          ) : reservations.length === 0 ? (
            <Typography variant="body2" sx={{ color: UI.text2 }}>
              {t("reservations.empty")}
            </Typography>
          ) : (
            <Stack spacing={2}>
              {upcoming.length ? (
                <Stack spacing={1}>
                  <Typography variant="caption" sx={{ color: UI.text3, fontWeight: 800 }}>
                    {t("reservations.upcoming")}
                  </Typography>
                  <Stack component="ul" spacing={1} sx={{ m: 0, p: 0 }}>
                    {upcoming.map(renderRow)}
                  </Stack>
                  {/* Said plainly, next to the upcoming list, because this is
                      where the expectation is formed. */}
                  <Typography variant="caption" sx={{ color: UI.text3 }}>
                    {t("reservations.notGuaranteed")}
                  </Typography>
                </Stack>
              ) : null}

              {past.length ? (
                <Stack spacing={1}>
                  <Typography variant="caption" sx={{ color: UI.text3, fontWeight: 800 }}>
                    {t("reservations.past")}
                  </Typography>
                  <Stack component="ul" spacing={1} sx={{ m: 0, p: 0 }}>
                    {past.map(renderRow)}
                  </Stack>
                </Stack>
              ) : null}
            </Stack>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
