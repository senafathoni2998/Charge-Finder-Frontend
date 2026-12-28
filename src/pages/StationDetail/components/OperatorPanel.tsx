import { Button, Link, Stack, Typography } from "@mui/material";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import { Link as RouterLink } from "react-router";
import { useTranslation } from "react-i18next";
import { SectionCard } from "../../../components";
import { UI } from "../../../theme/theme";
import { operatorApp } from "../../../utils/operators";
import type { Station } from "../types";

/** How to charge at a real station. That is not up to this app, but to its operator. */
export default function OperatorPanel({
  station: { operator, source, status },
  onFindAnother,
}: {
  station: Station;
  onFindAnother: () => void;
}) {
  const { t } = useTranslation("stationDetail");
  const app = operatorApp(operator);

  if (status === "OFFLINE") {
    return (
      <SectionCard title={t("chargePanel.title")}>
        <Typography variant="body2" sx={{ color: UI.text }}>
          {t(source?.gone ? "operator.gone" : "operator.closed")}
        </Typography>
        <Button variant="contained" onClick={onFindAnother}>
          {t("chargePanel.actions.offline")}
        </Button>
      </SectionCard>
    );
  }

  return (
    <SectionCard title={t("chargePanel.title")}>
      <Typography variant="body2" sx={{ color: UI.text }}>
        {app
          ? t(app.showsFreePorts ? "operator.howAndPorts" : "operator.how", {
              app: app.name,
            })
          : operator
            ? t("operator.noApp", { operator })
            : t("operator.unknown")}
      </Typography>
      {app ? (
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
          {app.links.map(({ store, href }) => (
            <Button
              key={store}
              component="a"
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              variant={app.links.length > 1 ? "outlined" : "contained"}
              endIcon={<OpenInNewIcon />}
            >
              {t(app.links.length > 1 ? `operator.${store}` : "operator.open", {
                app: app.name,
              })}
            </Button>
          ))}
        </Stack>
      ) : null}
      <Typography variant="body2" sx={{ color: UI.text2 }}>
        {t("operator.tryIt")}{" "}
        <Link component={RouterLink} to="/?samples=1" sx={{ fontWeight: 700 }}>
          {t("operator.samples")}
        </Link>
      </Typography>
    </SectionCard>
  );
}
