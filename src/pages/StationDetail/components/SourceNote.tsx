import { Link, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { UI } from "../../../theme/theme";
import { DATA_LICENCE, OPEN_CHARGE_MAP } from "../../../utils/stations";
import { formatDay } from "../../../utils/time";
import type { Station } from "../types";

const LINK = { target: "_blank", rel: "noopener noreferrer" };

/** Whose data this is. The licence asks for it, and it is where a mistake is corrected. */
export default function SourceNote({
  source,
}: {
  source: NonNullable<Station["source"]>;
}) {
  const { t } = useTranslation("stationDetail");
  const checked = formatDay(source.verifiedAt);

  return (
    <Typography variant="body2" sx={{ color: UI.text2, px: 0.5 }}>
      {t("source.from")}{" "}
      <Link href={OPEN_CHARGE_MAP} {...LINK}>
        Open Charge Map
      </Link>
      ,{" "}
      <Link href={DATA_LICENCE} {...LINK}>
        CC BY 4.0
      </Link>
      , {t("common:stationCredit.adapted")}.{" "}
      {checked ? `${t("source.checked", { date: checked })} ` : null}
      <Link href={`${OPEN_CHARGE_MAP}/poi/details/${source.id}`} {...LINK}>
        {t("source.correct")}
      </Link>
    </Typography>
  );
}
