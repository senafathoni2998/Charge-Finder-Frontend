import type { ReactNode } from "react";
import {
  Box,
  Button,
  Card,
  Divider,
  Skeleton,
  Stack,
  Typography,
} from "@mui/material";
import BlockIcon from "@mui/icons-material/Block";
import CheckIcon from "@mui/icons-material/Check";
import DirectionsIcon from "@mui/icons-material/Directions";
import EventAvailableIcon from "@mui/icons-material/EventAvailable";
import RateReviewIcon from "@mui/icons-material/RateReview";
import ShareIcon from "@mui/icons-material/Share";
import { useTranslation } from "react-i18next";
import { StarRating, TrustBadge } from "../../../components";
import type { UserCar } from "../../../features/auth/authSlice";
import { UI } from "../../../theme/theme";
import { resolveAssetUrl } from "../../../utils/assets";
import { carFits } from "../../../utils/cars";
import StationFacts from "../../MainPage/components/StationFacts";
import StationFootnote from "../../MainPage/components/StationFootnote";
import StatusChip from "../../MainPage/components/StatusChip";
import type { Station } from "../types";
import CopyCoordinates from "./CopyCoordinates";

type OverviewProps = {
  station: Station;
  isChargingHere: boolean;
  cars: UserCar[];
  /** Null when we do not know where the driver is. */
  distanceKm: number | null;
  /** Left out when there is nothing to drive to. */
  onOpenMaps?: () => void;
  onShare: () => void;
  /** Left out for visitors: both are done in someone's name. */
  onReserve?: () => void;
  onReport?: () => void;
};

/** Which station this is, and whether it is worth driving to. */
export default function StationOverviewSection(
  props: OverviewProps | { /** Still loading. */ station: null },
) {
  const { station } = props;
  const { t } = useTranslation("stationDetail");
  const photoUrl = resolveAssetUrl(station?.featuredImage);

  return (
    <Card
      variant="outlined"
      sx={{
        borderRadius: 4,
        borderColor: UI.border2,
        backgroundColor: UI.surface,
        boxShadow: "0 10px 22px rgba(10,10,16,0.06)",
      }}
    >
      {station && photoUrl ? (
        <Box
          component="img"
          src={photoUrl}
          alt={t("overview.featuredAlt", { name: station.name })}
          sx={{
            display: "block",
            width: "100%",
            height: { xs: 180, sm: 260 },
            objectFit: "cover",
          }}
        />
      ) : (
        <Box sx={{ height: 6, background: UI.brandGradStrong }} />
      )}
      <Box sx={{ p: 2.25 }}>
        {station ? (
          <Overview {...(props as OverviewProps)} />
        ) : (
          <Stack spacing={1.25}>
            <Skeleton variant="rounded" height={26} width="70%" />
            <Skeleton variant="rounded" height={18} width="50%" />
            <Skeleton variant="rounded" height={26} width="60%" />
            <Skeleton variant="rounded" height={56} />
          </Stack>
        )}
      </Box>
    </Card>
  );
}

function Overview({
  station,
  isChargingHere,
  cars,
  distanceKm,
  onOpenMaps,
  onShare,
  onReserve,
  onReport,
}: OverviewProps) {
  const { t } = useTranslation("stationDetail");
  const listed = { ...station, distanceKm };

  return (
    <Stack spacing={1.75}>
      <Stack direction="row" spacing={1} sx={{ alignItems: "flex-start" }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography
            component="h1"
            sx={{
              fontSize: 22,
              fontWeight: 950,
              lineHeight: 1.2,
              color: UI.text,
            }}
          >
            {station.name}
          </Typography>
          <Typography variant="body2" sx={{ color: UI.text2, mt: 0.5 }}>
            {station.address}
          </Typography>
        </Box>
        <StatusChip status={station.status} isChargingHere={isChargingHere} />
      </Stack>

      <Stack
        direction="row"
        spacing={1}
        useFlexGap
        sx={{
          alignItems: "center",
          flexWrap: "wrap",
          "&:empty": { display: "none" },
        }}
      >
        <StationFacts station={listed} />
        {station.ratingCount ? (
          <StarRating
            value={station.ratingAverage}
            count={station.ratingCount}
            showValue
            size="small"
          />
        ) : null}
        <TrustBadge
          score={station.trustScore}
          sampleCount={station.trustSampleCount}
          broken={station.reportedBroken}
        />
      </Stack>

      <CarFit station={station} cars={cars} />

      <StationFootnote station={listed} />

      <Stack direction="row" spacing={1}>
        {onOpenMaps ? (
          <SideAction
            icon={<DirectionsIcon />}
            label={t("overview.directions")}
            onClick={onOpenMaps}
          />
        ) : null}
        {onReserve ? (
          <SideAction
            icon={<EventAvailableIcon />}
            label={t("overview.reserve")}
            onClick={onReserve}
          />
        ) : null}
        {onReport ? (
          <SideAction
            icon={<RateReviewIcon />}
            label={t("overview.report")}
            onClick={onReport}
          />
        ) : null}
        <SideAction
          icon={<ShareIcon />}
          label={t("overview.share")}
          onClick={onShare}
        />
      </Stack>

      <Divider sx={{ borderColor: UI.border2 }} />

      {station.notes ? (
        <Typography variant="body2" sx={{ color: UI.text }}>
          {station.notes}
        </Typography>
      ) : null}
      <CopyCoordinates lat={station.lat} lng={station.lng} />
    </Stack>
  );
}

/** Whether the driver's own car can plug in here. Says nothing when that is unknown. */
function CarFit({ station, cars }: { station: Station; cars: UserCar[] }) {
  const { t } = useTranslation("stationDetail");
  const known = cars.filter((car) => car.connectorTypes.length);
  if (!known.length || !station.connectors.length) return null;

  const fitting = known.filter((car) => carFits(car, station.connectors));
  const fits = fitting.length > 0;
  const names = (fits ? fitting : known).map((car) => car.name).join(", ");
  const Icon = fits ? CheckIcon : BlockIcon;

  return (
    <Stack
      direction="row"
      spacing={0.75}
      sx={{ alignItems: "center", color: fits ? UI.brand : "error.main" }}
    >
      <Icon sx={{ fontSize: 18 }} />
      {/* "pretty": without it the 5 of "Ioniq 5" ended up alone on a line. */}
      <Typography variant="body2" sx={{ fontWeight: 700, textWrap: "pretty" }}>
        {t(fits ? "overview.fits" : "overview.fitsNot", { cars: names })}
      </Typography>
    </Stack>
  );
}

// Icon over label on phones, where four of them share one row.
function SideAction({
  icon,
  label,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <Button
      variant="outlined"
      onClick={onClick}
      startIcon={icon}
      sx={{
        flex: { xs: 1, sm: "0 1 auto" },
        minWidth: 0,
        flexDirection: { xs: "column", sm: "row" },
        px: { xs: 0.5, sm: 2 },
        gap: { xs: 0.25, sm: 1 },
        fontSize: { xs: 12.5, sm: 14 },
        letterSpacing: 0,
        "& .MuiButton-startIcon": { mx: 0, color: UI.brand },
      }}
    >
      {label}
    </Button>
  );
}
