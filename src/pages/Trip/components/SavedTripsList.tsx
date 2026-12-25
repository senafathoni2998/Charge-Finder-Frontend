import { useState } from "react";
import {
  Box,
  Button,
  IconButton,
  Skeleton,
  Stack,
  Typography,
} from "@mui/material";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import { useTranslation } from "react-i18next";
import type { SavedTrip } from "../../../api/trips";
import { ConfirmDialog, LoadError } from "../../../components";
import { ROW_SX, UI } from "../../../theme/theme";
import { formatDistance } from "../../../utils/distance";
import { pointLabel } from "../../../utils/places";

type SavedTripsListProps = {
  /** Null while they load, or when they could not be. */
  trips: SavedTrip[] | null;
  error: string | null;
  onRetry: () => void;
  onOpen: (trip: SavedTrip) => void;
  /** Answers with what went wrong, or null. */
  onDelete: (tripId: string) => Promise<string | null>;
};

export default function SavedTripsList({
  trips,
  error,
  onRetry,
  onOpen,
  onDelete,
}: SavedTripsListProps) {
  const { t } = useTranslation("trip");
  // Kept while the question closes, so that its text does not vanish before it does.
  const [chosen, setChosen] = useState<SavedTrip | null>(null);
  const [asking, setAsking] = useState(false);

  if (error) return <LoadError message={error} onRetry={onRetry} />;
  if (!trips) {
    return (
      <Stack spacing={1}>
        <Skeleton variant="rounded" height={72} />
        <Skeleton variant="rounded" height={72} />
      </Stack>
    );
  }
  if (!trips.length) {
    return (
      <Typography variant="body2" sx={{ color: UI.text2 }}>
        {t("saved.empty")}
      </Typography>
    );
  }

  const route = (trip: SavedTrip) =>
    t("saved.route", {
      from: pointLabel(trip.origin),
      to: pointLabel(trip.destination),
    });
  const title = (trip: SavedTrip) => trip.name || route(trip);

  return (
    <>
      <Stack
        component="ul"
        role="list"
        spacing={1}
        sx={{ m: 0, p: 0, listStyle: "none" }}
      >
        {trips.map((trip) => (
          <Stack
            key={trip.id}
            component="li"
            direction="row"
            spacing={0.5}
            sx={{ ...ROW_SX, alignItems: "center" }}
          >
            <Box sx={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
              <Typography sx={{ fontWeight: 800, color: UI.text }}>
                {title(trip)}
              </Typography>
              {trip.name ? (
                <Typography variant="body2" sx={{ color: UI.text2 }}>
                  {route(trip)}
                </Typography>
              ) : null}
              <Typography variant="body2" sx={{ color: UI.text2 }}>
                {t("saved.summary", {
                  count: trip.totalStops ?? 0,
                  distance: formatDistance(
                    trip.totalDistanceKm ?? trip.directDistanceKm,
                  ),
                })}
              </Typography>
            </Box>
            <Button size="small" variant="outlined" onClick={() => onOpen(trip)}>
              {t("saved.open")}
            </Button>
            <IconButton
              aria-label={t("saved.delete", { name: title(trip) })}
              onClick={() => {
                setChosen(trip);
                setAsking(true);
              }}
            >
              <DeleteOutlineIcon />
            </IconButton>
          </Stack>
        ))}
      </Stack>

      <ConfirmDialog
        open={asking}
        title={t("saved.deleteTitle")}
        message={chosen ? title(chosen) : ""}
        confirmLabel={t("actions.delete", { ns: "common" })}
        onConfirm={() => (chosen ? onDelete(chosen.id) : null)}
        onClose={() => setAsking(false)}
      />
    </>
  );
}
