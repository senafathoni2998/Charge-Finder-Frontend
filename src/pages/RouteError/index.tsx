import { Button } from "@mui/material";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutlineOutlined";
import { isRouteErrorResponse, useNavigate, useRouteError } from "react-router";
import { useTranslation } from "react-i18next";
import { ProblemPage } from "../../components";

/**
 * For a page that broke, or whose code could not be fetched: without a connection, or
 * in a tab that was open while a new version went live. Loading it again helps then.
 */
export default function RouteErrorPage() {
  const error = useRouteError();
  const navigate = useNavigate();
  const { t } = useTranslation("routeError");
  const detail = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : "";

  return (
    <ProblemPage
      icon={<ErrorOutlineIcon />}
      title={t("title")}
      description={t("description")}
      detail={detail ? t("detail", { detail }) : undefined}
    >
      <Button variant="contained" onClick={() => navigate(0)}>
        {t("retry")}
      </Button>
      {/* Loads the whole app again. The router remembers which page failed, so that one
          would still be broken for somebody who came back to it from the map. */}
      <Button variant="outlined" href="/">
        {t("backToMap")}
      </Button>
    </ProblemPage>
  );
}
