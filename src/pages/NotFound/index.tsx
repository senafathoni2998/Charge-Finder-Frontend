import { Button } from "@mui/material";
import ReportGmailerrorredIcon from "@mui/icons-material/ReportGmailerrorred";
import { Link, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { ProblemPage, SEO } from "../../components";

/** For an address that leads nowhere. */
export default function NotFoundPage() {
  const { pathname } = useLocation();
  const { t } = useTranslation("notFound");

  return (
    <ProblemPage
      icon={<ReportGmailerrorredIcon />}
      title={t("title")}
      description={t("description")}
      detail={t("requestedPath", { path: pathname })}
    >
      <SEO title={t("title")} noIndex />
      <Button variant="contained" component={Link} to="/" replace>
        {t("backToMap")}
      </Button>
    </ProblemPage>
  );
}
