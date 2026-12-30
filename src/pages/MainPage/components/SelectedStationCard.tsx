import {
  Box,
  Button,
  Card,
  CardContent,
  IconButton,
  Stack,
  Typography,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import DirectionsIcon from "@mui/icons-material/Directions";
import { useTranslation } from "react-i18next";
import { StationThumb, TrustBadge } from "../../../components";
import { UI } from "../../../theme/theme";
import ConnectorChip from "./ConnectorChip";
import StationFacts from "./StationFacts";
import StationFootnote from "./StationFootnote";
import StatusChip from "./StatusChip";
import type { StationWithDistance } from "../types";

type SelectedStationCardProps = {
  station: StationWithDistance;
  onViewDetails: () => void;
  onRoute: () => void;
  onClose: () => void;
};

// Renders the selected station summary over the map.
export default function SelectedStationCard({
  station,
  onViewDetails,
  onRoute,
  onClose,
}: SelectedStationCardProps) {
  const { t } = useTranslation("mainPage");
  return (
    <Card
      elevation={0}
      sx={{
        borderRadius: 4,
        border: `1px solid ${UI.border}`,
        backgroundColor: UI.surface2,
        backdropFilter: "blur(10px)",
        boxShadow: UI.shadow,
      }}
    >
      <CardContent sx={{ p: 2, "&:last-child": { pb: 2 } }}>
        <Stack spacing={1.25}>
          <Stack direction="row" spacing={1.25} sx={{ alignItems: "flex-start" }}>
            <StationThumb station={station} />
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography
                sx={{ fontWeight: 950, lineHeight: 1.2, color: UI.text }}
              >
                {station.name}
              </Typography>
              <Typography variant="body2" noWrap sx={{ color: UI.text2 }}>
                {station.address}
              </Typography>
            </Box>
            <StatusChip
              status={station.status}
              isChargingHere={station.isChargingHere}
            />
            <IconButton
              size="small"
              onClick={onClose}
              aria-label={t("common:actions.close")}
              sx={{ mt: -0.25, mr: -0.75, color: UI.text2 }}
            >
              <CloseIcon fontSize="small" />
            </IconButton>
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
            <StationFacts station={station} />
          </Stack>

          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
            {station.connectors.map((connector, idx) => (
              <ConnectorChip
                key={idx}
                type={connector.type}
                powerKW={connector.powerKW}
              />
            ))}
            <TrustBadge
              score={station.trustScore}
              sampleCount={station.trustSampleCount}
              broken={station.reportedBroken}
            />
          </Stack>

          <StationFootnote station={station} />

          <Stack direction="row" spacing={1}>
            <Button
              variant="contained"
              fullWidth
              onClick={onViewDetails}
              sx={{
                textTransform: "none",
                borderRadius: 3,
                boxShadow: "0 14px 40px rgba(124,92,255,0.14)",
                background: UI.brandGradStrong,
                color: "white",
              }}
            >
              {t("station.viewDetails")}
            </Button>
            <Button
              variant="outlined"
              onClick={onRoute}
              startIcon={<DirectionsIcon />}
              sx={{
                flexShrink: 0,
                textTransform: "none",
                borderRadius: 3,
                borderColor: UI.border,
                backgroundColor: "rgba(10,10,16,0.02)",
                color: UI.text,
              }}
            >
              {t("station.route")}
            </Button>
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}
