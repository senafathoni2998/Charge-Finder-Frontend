import { Box, Skeleton, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import {
  fetchChargingHistory,
  type ChargingHistoryEntry,
} from "../../../api/chargingHistory";
import { LoadError, SectionCard, StationLink, Tag } from "../../../components";
import { useRequest } from "../../../hooks/useRequest";
import { ROW_SX, UI } from "../../../theme/theme";
import { formatSlot } from "../../../utils/time";

/** Where the driver charged in the last few days. */
export default function ChargingHistoryCard() {
  const { t } = useTranslation("profile");
  const { result, reload } = useRequest(fetchChargingHistory);

  const battery = (entry: ChargingHistoryEntry) => {
    const { startingBatteryPercent: from, batteryPercentage: to } = entry;
    if (to == null) return null;
    return from == null || from === to
      ? t("history.battery", { percent: to })
      : t("history.batteryChange", { from, to });
  };

  return (
    <SectionCard title={t("history.title")} subtitle={t("history.subtitle")}>
      {!result ? (
        <Skeleton variant="rounded" height={104} sx={{ borderRadius: 3 }} />
      ) : !result.ok ? (
        <LoadError message={result.error ?? ""} onRetry={() => void reload()} />
      ) : result.history.length ? (
        <Stack component="ul" spacing={1} sx={{ m: 0, p: 0 }}>
          {result.history.map((entry) => (
            <Box
              component="li"
              key={entry._id}
              sx={{ ...ROW_SX, listStyle: "none" }}
            >
              <Stack
                direction="row"
                spacing={1}
                sx={{ alignItems: "flex-start", justifyContent: "space-between" }}
              >
                <StationLink
                  id={entry.station}
                  name={entry.stationName || t("history.session")}
                />
                {entry.outcome === "CANCELLED" ? (
                  <Tag label={t("history.outcome.cancelled")} />
                ) : (
                  <Tag
                    tone="good"
                    label={t("history.outcome.completed")}
                  />
                )}
              </Stack>
              <Typography sx={{ color: UI.text, mt: 0.25 }}>
                {formatSlot(entry.endedAt) || t("history.unknownTime")}
              </Typography>
              {[
                [entry.vehicleName, entry.connectorType]
                  .filter(Boolean)
                  .join(", "),
                battery(entry),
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
            </Box>
          ))}
        </Stack>
      ) : (
        <Typography variant="body2" sx={{ color: UI.text2 }}>
          {t("history.empty")}
        </Typography>
      )}
    </SectionCard>
  );
}
