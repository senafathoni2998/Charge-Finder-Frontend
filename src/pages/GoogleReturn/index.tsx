import { Alert, Button, Link, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { Link as RouterLink, useLoaderData, useRevalidator } from "react-router";
import { AuthCard, AuthPage } from "../../components";
import { UI } from "../../theme/theme";
import type { googleReturnLoader } from "./googleReturnRoute";

export { googleReturnLoader } from "./googleReturnRoute";

/** Where the server sends people who come back from Google. */
export default function GoogleReturnPage() {
  const { t } = useTranslation("login");
  const { result, next } = useLoaderData<typeof googleReturnLoader>();
  const { state, revalidate } = useRevalidator();

  if (result.ok) {
    return (
      <AuthPage title={t("google.passwordGone.title")}>
        <AuthCard title={t("google.passwordGone.title")} subtitle={result.email}>
          <Typography variant="body2" sx={{ color: UI.text2 }}>
            {t("google.passwordGone.why")}
          </Typography>
          <Typography variant="body2" sx={{ color: UI.text2 }}>
            {t("google.passwordGone.next")}
          </Typography>
          <Button component={RouterLink} to={next} replace variant="contained" size="large">
            {t("google.passwordGone.goOn")}
          </Button>
        </AuthCard>
      </AuthPage>
    );
  }

  return (
    <AuthPage title={t("google.title")}>
      <AuthCard title={t("google.title")} subtitle={t("google.notDone")}>
        <Alert severity="error" sx={{ borderRadius: 3 }}>
          {result.error}
        </Alert>
        <Stack spacing={1} sx={{ alignItems: "flex-start" }}>
          <Button
            variant="contained"
            size="large"
            fullWidth
            disabled={state !== "idle"}
            onClick={() => void revalidate()}
          >
            {t("google.tryAgain")}
          </Button>
          <Link
            component={RouterLink}
            to={`/login?next=${encodeURIComponent(next)}`}
            replace
            variant="body2"
            underline="hover"
            sx={{ fontWeight: 700, py: 1 }}
          >
            {t("forgot.back")}
          </Link>
        </Stack>
      </AuthCard>
    </AuthPage>
  );
}
