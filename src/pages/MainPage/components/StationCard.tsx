import {
  Box,
  Card,
  CardActionArea,
  CardContent,
  Stack,
  Typography,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import { UI } from "../../../theme/theme";
import ConnectorChip from "./ConnectorChip";
import StationFacts from "./StationFacts";
import StationFootnote from "./StationFootnote";
import StatusChip from "./StatusChip";
import { resolveAssetUrl } from "../../../utils/assets";
import { StarRating, TrustBadge } from "../../../components";
import type { Connector } from "../../../models/model";
import type { StationWithDistance } from "../types";

type StationCardProps = {
  s: StationWithDistance;
  selectedId: string | null;
  focusStation: (station: StationWithDistance) => void;
};

const StationCard = ({ s, selectedId, focusStation }: StationCardProps) => {
  const { t } = useTranslation("mainPage");
  const thumbnailUrl = resolveAssetUrl(s.featuredImage);
  return (
    <Card
      variant="outlined"
      sx={{
        borderRadius: 3,
        borderColor: selectedId === s.id ? "rgba(124,92,255,0.35)" : UI.border2,
        backgroundColor:
          selectedId === s.id ? "rgba(124,92,255,0.08)" : UI.surface,
        boxShadow:
          selectedId === s.id ? "none" : "0 10px 22px rgba(10,10,16,0.06)",
        transition:
          "transform 120ms ease, border-color 120ms ease, box-shadow 120ms ease",
        "&:hover": {
          transform: "translateY(-1px)",
          borderColor: UI.border,
          boxShadow: "0 14px 26px rgba(10,10,16,0.08)",
        },
      }}
    >
      {/* CardActionArea, not an onClick on the Card. The list is the only
          non-map route to a station — markers live on a <canvas> and are
          invisible to assistive tech — so a div with a click handler left
          keyboard and screen-reader users with no way in at all. This gives a
          real button role, tab focus, Enter/Space activation and a focus ring. */}
      <CardActionArea
        onClick={() => focusStation(s)}
        aria-label={t("stations.openStation", { name: s.name })}
        aria-current={selectedId === s.id ? "true" : undefined}
        sx={{ borderRadius: 3 }}
      >
      <CardContent sx={{ p: 2 }}>
        <Stack spacing={1.25}>
          <Stack
            direction="row"
            sx={{ justifyContent: "space-between", alignItems: "flex-start" }}
            spacing={1}
          >
            <Stack direction="row" spacing={1.25} sx={{ minWidth: 0 }}>
              {thumbnailUrl ? (
                <Box
                  component="img"
                  loading="lazy"
                  src={thumbnailUrl}
                  alt=""
                  sx={{
                    width: 52,
                    height: 52,
                    flexShrink: 0,
                    objectFit: "cover",
                    borderRadius: 2,
                    border: `1px solid ${UI.border2}`,
                  }}
                />
              ) : null}
              <Box sx={{ minWidth: 0 }}>
                <Typography
                  sx={{ fontWeight: 850, lineHeight: 1.1, color: UI.text }}
                >
                  {s.name}
                </Typography>
                <Typography variant="body2" sx={{ color: UI.text2 }}>
                  {s.address}
                </Typography>
              </Box>
            </Stack>
            <StatusChip status={s.status} isChargingHere={s.isChargingHere} />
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
            <StationFacts station={s} />
          </Stack>

          <Stack
            direction="row"
            spacing={1}
            useFlexGap
            sx={{ alignItems: "center", flexWrap: "wrap" }}
          >
            {s.connectors.slice(0, 3).map((c: Connector, idx: number) => (
              <ConnectorChip key={idx} type={c.type} powerKW={c.powerKW} />
            ))}
            {s.ratingCount ? (
              <StarRating value={s.ratingAverage} count={s.ratingCount} size="small" />
            ) : null}
            {/* Distinct from the star rating on purpose. Stars are an opinion of
                the place; this is whether the charger physically works, which is
                the question the map is actually being asked. */}
            <TrustBadge
              score={s.trustScore}
              sampleCount={s.trustSampleCount}
              broken={s.reportedBroken}
            />
          </Stack>

          <StationFootnote station={s} />
        </Stack>
      </CardContent>
      </CardActionArea>
    </Card>
  );
};

export default StationCard;
