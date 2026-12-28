import {
  Box,
  Button,
  ButtonBase,
  CircularProgress,
  Stack,
  Typography,
} from "@mui/material";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { UI } from "../../../theme/theme";
import { formatDistance } from "../../../utils/distance";
import { isReal } from "../../../utils/stations";
import { isUnreliable } from "../../../utils/trust";
import { MAX_RADIUS_KM } from "../constants";
import { isFree } from "../reach";
import type { StationsState, StationWithDistance } from "../types";

const PANEL_SX = {
  boxSizing: "border-box",
  width: "100%",
  px: 2,
  py: 1.5,
  borderRadius: 4,
  border: `1px solid ${UI.border}`,
  backgroundColor: UI.surface,
  boxShadow: UI.shadow,
  color: UI.text,
};

// A message with at most one way forward.
function Message({
  children,
  action,
}: {
  children: ReactNode;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <Stack
      direction="row"
      spacing={1.5}
      sx={{ ...PANEL_SX, alignItems: "center", justifyContent: "space-between" }}
    >
      <Typography variant="body2" sx={{ fontWeight: 700 }}>
        {children}
      </Typography>
      {action ? (
        <Button
          size="small"
          onClick={action.onClick}
          sx={{
            flexShrink: 0,
            textTransform: "none",
            fontWeight: 800,
            color: UI.brand,
          }}
        >
          {action.label}
        </Button>
      ) : null}
    </Stack>
  );
}

type NearbySummaryProps = StationsState & {
  stations: StationWithDistance[];
  radiusKm: number;
  onOpenList: () => void;
  /** Search as far as the distance filter allows. */
  onWiden: () => void;
};

/**
 * The bar at the bottom of the phone map. It answers "where can I charge now", as far as
 * that is known, and opens the full list, so the map stays visible until that is wanted.
 */
export default function NearbySummary({
  stations,
  totalCount,
  radiusKm,
  loading,
  error,
  onOpenList,
  onRetry,
  onClearFilters,
  onWiden,
}: NearbySummaryProps) {
  const { t } = useTranslation("mainPage");

  if (stations.length) {
    const real = stations.some(isReal);
    // Nobody knows whether a real one is free, so all that are open count.
    const open = stations.filter(
      real ? ({ status }) => status !== "OFFLINE" : isFree,
    );
    const nearest = open.find((station) => !isUnreliable(station));
    const distance = formatDistance(nearest?.distanceKm);
    const none = real
      ? "noneUsable"
      : open.length
        ? "freeUnreliable"
        : "noneFree";
    const found = real ? "nearest" : "nearestFree";
    return (
      <ButtonBase
        onClick={onOpenList}
        sx={{
          ...PANEL_SX,
          justifyContent: "space-between",
          gap: 1.5,
          textAlign: "left",
          font: "inherit",
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontWeight: 900 }}>
            {t("stations.within", { count: stations.length, radius: radiusKm })}
          </Typography>
          <Typography variant="body2" noWrap sx={{ color: UI.text2 }}>
            {!nearest
              ? t(`stations.${none}`)
              : distance
                ? // Distance first, because a long name gets cut off at the end.
                  t(`stations.${found}At`, { name: nearest.name, distance })
                : t(`stations.${found}`, { name: nearest.name })}
          </Typography>
        </Box>
        <Stack
          direction="row"
          spacing={0.25}
          sx={{ alignItems: "center", flexShrink: 0, color: UI.brand }}
        >
          <Typography variant="body2" sx={{ fontWeight: 800 }}>
            {t("stations.openList")}
          </Typography>
          <ExpandLessIcon fontSize="small" />
        </Stack>
      </ButtonBase>
    );
  }

  if (loading) {
    return (
      <Stack
        role="status"
        direction="row"
        spacing={1.5}
        sx={{ ...PANEL_SX, alignItems: "center" }}
      >
        <CircularProgress size={18} />
        <Typography variant="body2" sx={{ fontWeight: 700 }}>
          {t("stations.loading")}
        </Typography>
      </Stack>
    );
  }

  if (error) {
    return (
      <Message action={{ label: t("stations.retry"), onClick: onRetry }}>
        {t("stations.error")}
      </Message>
    );
  }

  if (totalCount > 0) {
    return (
      <Message
        action={{ label: t("stations.clearFilters"), onClick: onClearFilters }}
      >
        {t("stations.empty")}
      </Message>
    );
  }

  return (
    <Message
      action={
        radiusKm < MAX_RADIUS_KM
          ? {
              label: t("stations.widen", { radius: MAX_RADIUS_KM }),
              onClick: onWiden,
            }
          : undefined
      }
    >
      {t("stations.noneNearby")}
    </Message>
  );
}
