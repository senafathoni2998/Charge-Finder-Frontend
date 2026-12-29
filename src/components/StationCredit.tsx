import { Link, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { UI } from "../theme/theme";
import { DATA_LICENCE, OPEN_CHARGE_MAP } from "../utils/stations";

const LINK = { target: "_blank", rel: "noopener noreferrer" };

/** Whose data the real stations are. The licence asks for it wherever they are shown. */
export default function StationCredit() {
  const { t } = useTranslation("common");
  return (
    <Typography variant="caption" component="p" sx={{ color: UI.text2 }}>
      {t("stationCredit.label")}:{" "}
      <Link href={OPEN_CHARGE_MAP} {...LINK}>
        Open Charge Map
      </Link>{" "}
      (
      <Link href={DATA_LICENCE} {...LINK}>
        CC BY 4.0
      </Link>
      ), {t("stationCredit.adapted")}
    </Typography>
  );
}
