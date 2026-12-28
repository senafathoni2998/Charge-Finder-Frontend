import { Box, Skeleton, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import type { UserCar } from "../../../features/auth/authSlice";
import { UI } from "../../../theme/theme";
import type { Station } from "../types";
import ConnectorRow from "./ConnectorRow";
import { SectionCard } from "../../../components";

type ConnectorsSectionProps = {
  /** Null while the station is loading. */
  station: Station | null;
  /** The numbers are being kept up to date. */
  live: boolean;
  cars: UserCar[];
};

// A small pulsing "Live" pill shown once availability polling is active.
function LiveIndicator() {
  const { t } = useTranslation("stationDetail");
  return (
    <Stack
      direction="row"
      spacing={0.75}
      sx={{
        alignItems: "center",
        px: 1,
        py: 0.25,
        borderRadius: 999,
        border: "1px solid rgba(46,125,50,0.3)",
        backgroundColor: "rgba(46,125,50,0.08)",
      }}
    >
      <Box
        sx={{
          width: 8,
          height: 8,
          borderRadius: "50%",
          backgroundColor: "#2e7d32",
          animation: "cfLivePulse 1.6s ease-in-out infinite",
          "@keyframes cfLivePulse": {
            "0%, 100%": { opacity: 1 },
            "50%": { opacity: 0.3 },
          },
          "@media (prefers-reduced-motion: reduce)": { animation: "none" },
        }}
      />
      <Typography variant="caption" sx={{ color: UI.text2, fontWeight: 800 }}>
        {t("connectors.live")}
      </Typography>
    </Stack>
  );
}

/** What there is to plug in to, and how much of it is free. */
export default function ConnectorsSection({
  station,
  live,
  cars,
}: ConnectorsSectionProps) {
  const { t } = useTranslation("stationDetail");
  const offline = station?.status === "OFFLINE";

  return (
    <SectionCard
      title={t("connectors.title")}
      right={station && live && !offline ? <LiveIndicator /> : undefined}
    >
      <Stack spacing={1.2}>
        {!station ? (
          <>
            <Skeleton variant="rounded" height={72} />
            <Skeleton variant="rounded" height={72} />
          </>
        ) : station.connectors.length ? (
          station.connectors.map((connector) => (
            <ConnectorRow
              key={`${connector.type}-${connector.powerKW}`}
              c={connector}
              offline={offline}
              fits={cars.some((car) =>
                car.connectorTypes.includes(connector.type),
              )}
            />
          ))
        ) : (
          <Typography variant="body2" sx={{ color: UI.text2 }}>
            {t("connectors.none")}
          </Typography>
        )}
      </Stack>
    </SectionCard>
  );
}
