import { Box, Button, Chip, Skeleton, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { UI } from "../../../theme/theme";
import StationCard from "./StationCard";
import type { StationWithDistance } from "../types";

type StationsListProps = {
  stations: StationWithDistance[];
  selectedId: string | null;
  onFocusStation: (station: StationWithDistance) => void;
  /** Stations loaded before filtering. Distinguishes "nothing nearby" from
   *  "your filters hid everything" — two problems with different fixes. */
  totalCount?: number;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onClearFilters?: () => void;
};

const SKELETON_COUNT = 4;

// A bordered panel used by every non-list state, so loading, error and the two
// empty cases share one shape and only their content differs.
function StatePanel({ children }: { children: React.ReactNode }) {
  return (
    <Box
      sx={{
        p: 2,
        borderRadius: 3,
        border: `1px dashed ${UI.border}`,
        backgroundColor: UI.surface,
      }}
    >
      {children}
    </Box>
  );
}

// Renders the filtered station list with a count badge.
//
// The four states below used to collapse into one: any empty list rendered
// "No stations match your filters", including while the very first request was
// still in flight and when the network had failed outright. A first-time user's
// most likely experience was therefore being blamed for filters they had never
// touched, with no indication anything was still loading or had gone wrong.
export default function StationsList({
  stations,
  selectedId,
  onFocusStation,
  totalCount,
  loading = false,
  error = null,
  onRetry,
  onClearFilters,
}: StationsListProps) {
  const { t } = useTranslation("mainPage");
  const loadedCount = totalCount ?? stations.length;
  const filtersHidEverything = !stations.length && loadedCount > 0;

  return (
    <Stack spacing={1.25}>
      <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
        <Typography sx={{ fontWeight: 900, color: UI.text }}>
          {t("stations.title")}
        </Typography>
        {/* A "0" while the first load is still running reads as a result, not as
            progress — so the badge waits for the count to mean something. */}
        {!loading && !error ? (
          <Chip
            size="small"
            label={`${stations.length}`}
            sx={{
              borderRadius: 999,
              backgroundColor: "rgba(10,10,16,0.04)",
              border: `1px solid ${UI.border2}`,
              color: UI.text2,
              fontWeight: 750,
            }}
          />
        ) : null}
      </Stack>

      <Stack spacing={1.2}>
        {loading ? (
          <Stack
            spacing={1.2}
            data-testid="stations-loading"
            aria-busy="true"
            aria-label={t("stations.loading")}
          >
            {Array.from({ length: SKELETON_COUNT }, (_, i) => (
              <Skeleton
                key={i}
                variant="rounded"
                height={92}
                sx={{ borderRadius: 3 }}
              />
            ))}
          </Stack>
        ) : error ? (
          <StatePanel>
            <Typography sx={{ fontWeight: 900, color: UI.text }}>
              {t("stations.error")}
            </Typography>
            <Typography variant="body2" sx={{ color: UI.text2, mt: 0.5 }}>
              {t("stations.errorHint")}
            </Typography>
            {onRetry ? (
              <Button size="small" onClick={onRetry} sx={{ mt: 1, px: 0 }}>
                {t("stations.retry")}
              </Button>
            ) : null}
          </StatePanel>
        ) : (
          <>
            {stations.length ? (
              // Real list semantics: a screen reader announces "list, 12 items"
              // and lets the user jump between them. A pile of sibling divs gives
              // no sense of how many results there are or where you are in them.
              <Stack component="ul" spacing={1.2} sx={{ listStyle: "none", m: 0, p: 0 }}>
                {stations.map((station) => (
                  <Box component="li" key={station.id}>
                    <StationCard
                      s={station}
                      selectedId={selectedId}
                      focusStation={onFocusStation}
                    />
                  </Box>
                ))}
              </Stack>
            ) : null}
            {!stations.length ? (
              <StatePanel>
                <Typography sx={{ fontWeight: 900, color: UI.text }}>
                  {filtersHidEverything
                    ? t("stations.empty")
                    : t("stations.noneNearby")}
                </Typography>
                <Typography variant="body2" sx={{ color: UI.text2, mt: 0.5 }}>
                  {filtersHidEverything
                    ? t("stations.emptyHint")
                    : t("stations.noneNearbyHint")}
                </Typography>
                {filtersHidEverything && onClearFilters ? (
                  <Button
                    size="small"
                    onClick={onClearFilters}
                    sx={{ mt: 1, px: 0 }}
                  >
                    {t("stations.clearFilters")}
                  </Button>
                ) : null}
              </StatePanel>
            ) : null}
          </>
        )}
      </Stack>
    </Stack>
  );
}
