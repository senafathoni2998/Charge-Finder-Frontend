import { Skeleton, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { UI } from "../../../theme/theme";
import { formatCurrency } from "../../../utils/distance";
import { isReal } from "../../../utils/stations";
import type { Station } from "../types";
import { InfoRow, SectionCard } from "../../../components";

/** The station's rates. Only the ones it has. */
export default function PricingSection({
  station,
}: {
  /** Null while the station is loading. */
  station: Station | null;
}) {
  const { t } = useTranslation("stationDetail");
  if (!station) {
    return (
      <SectionCard title={t("pricing.title")}>
        <Stack spacing={1}>
          <Skeleton variant="rounded" height={18} />
          <Skeleton variant="rounded" height={18} />
        </Stack>
      </SectionCard>
    );
  }

  const real = isReal(station);
  const { currency, parkingFee, ...rates } = station.pricing;
  const money = (value: number | undefined) =>
    value ? formatCurrency(currency, value) : undefined;
  const rows = [
    ["perKwh", money(rates.perKwh)],
    ["fastPerKwh", money(rates.fastPerKwh)],
    ["ultraFastPerKwh", money(rates.ultraFastPerKwh)],
    ["fastServiceFee", money(rates.fastServiceFee)],
    ["ultraFastServiceFee", money(rates.ultraFastServiceFee)],
    ["perMinute", money(rates.perMinute)],
    ["parking", parkingFee],
  ].filter((row): row is [string, string] => Boolean(row[1]));

  return (
    <SectionCard title={t("pricing.title")}>
      {rows.length ? (
        <Stack component="dl" spacing={1} sx={{ m: 0 }}>
          {rows.map(([key, value]) => (
            <InfoRow key={key} label={t(`pricing.${key}`)} value={value} />
          ))}
        </Stack>
      ) : (
        <Typography variant="body2" sx={{ color: UI.text2 }}>
          {t(real ? "pricing.unknown" : "pricing.none")}
        </Typography>
      )}
      {real && rows.length ? (
        <Typography variant="body2" sx={{ color: UI.text2 }}>
          {t("pricing.source")}
        </Typography>
      ) : null}
    </SectionCard>
  );
}
