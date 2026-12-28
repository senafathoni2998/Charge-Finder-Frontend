import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Alert, Button, InputAdornment, Link, Stack } from "@mui/material";
import LockIcon from "@mui/icons-material/Lock";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Link as RouterLink, useLocation } from "react-router";
import { AuthCard, AuthPage, PasswordField } from "../../components";
import {
  newPasswordFormSchema,
  type NewPasswordValues,
} from "../../forms/schemas";
import { tValidation } from "../../i18n/validation";
import { UI } from "../../theme/theme";
import {
  resetPasswordRequest,
  type LoginRequestResult,
} from "../Login/loginRoute";

const lock = (
  <InputAdornment position="start">
    <LockIcon sx={{ color: UI.text3 }} />
  </InputAdornment>
);

/** Where the link in the email leads. */
export default function ResetPasswordPage() {
  // Behind the #, which a browser does not send to any server.
  const token = useLocation().hash.slice(1);
  // Another link in the same tab only changes that part, and has to start over.
  return <NewPassword key={token} token={token} />;
}

function NewPassword({ token }: { token: string }) {
  const { t } = useTranslation("login");
  const [result, setResult] = useState<LoginRequestResult | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<NewPasswordValues>({
    resolver: zodResolver(newPasswordFormSchema),
    defaultValues: { password: "", confirm: "" },
    mode: "onTouched",
  });
  const { ref: passwordRef, ...passwordField } = register("password");
  const { ref: confirmRef, ...confirmField } = register("confirm");

  const save = handleSubmit(async ({ password }) => {
    setResult(null);
    setResult(await resetPasswordRequest({ token, password }));
  });

  const error = result && !result.ok ? result.error : null;
  const problem = token ? error : t("reset.incomplete");

  return (
    <AuthPage title={t("reset.title")}>
      <AuthCard title={t("reset.title")} subtitle={t("reset.subtitle")}>
        {/* The link is used up, so there is nothing more to do here. */}
        {result?.ok || result?.notKept ? (
          <>
            <Alert
              severity={result.ok ? "success" : "warning"}
              sx={{ borderRadius: 3, overflowWrap: "anywhere" }}
            >
              {result.ok ? t("reset.saved", { email: result.email }) : error}
            </Alert>
            <Button
              component={RouterLink}
              to={result.ok ? "/" : "/login"}
              replace
              variant="contained"
              size="large"
              sx={{ textAlign: "center" }}
            >
              {t(result.ok ? "reset.toMap" : "forgot.back")}
            </Button>
          </>
        ) : (
          <>
            <Stack component="form" onSubmit={save} noValidate spacing={2}>
              {token ? (
                <>
                  <PasswordField
                    label={t("reset.password")}
                    inputRef={passwordRef}
                    {...passwordField}
                    autoComplete="new-password"
                    error={!!errors.password}
                    helperText={
                      tValidation(t, errors.password?.message) ||
                      t("password.hint", { ns: "common" })
                    }
                    startAdornment={lock}
                  />
                  <PasswordField
                    label={t("reset.confirm")}
                    inputRef={confirmRef}
                    {...confirmField}
                    autoComplete="new-password"
                    error={!!errors.confirm}
                    helperText={tValidation(t, errors.confirm?.message)}
                    startAdornment={lock}
                  />
                </>
              ) : null}
              {problem ? (
                <Alert severity="error" sx={{ borderRadius: 3 }}>
                  {problem}
                </Alert>
              ) : null}
              {token ? (
                <Button
                  type="submit"
                  variant="contained"
                  size="large"
                  disabled={isSubmitting}
                >
                  {t(isSubmitting ? "reset.saving" : "reset.save")}
                </Button>
              ) : null}
            </Stack>
            <Stack spacing={1} sx={{ alignItems: "flex-start" }}>
              <Link
                component={RouterLink}
                to="/forgot-password"
                variant="body2"
                underline="hover"
                sx={{ fontWeight: 700, py: 1 }}
              >
                {t("reset.newLink")}
              </Link>
              <Link
                component={RouterLink}
                to="/login"
                variant="body2"
                underline="hover"
                sx={{ fontWeight: 700, py: 1 }}
              >
                {t("forgot.back")}
              </Link>
            </Stack>
          </>
        )}
      </AuthCard>
    </AuthPage>
  );
}
