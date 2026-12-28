import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Alert,
  Button,
  InputAdornment,
  Link,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import EmailIcon from "@mui/icons-material/Email";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";
import { AuthCard, AuthPage } from "../../components";
import {
  forgotPasswordSchema,
  type ForgotPasswordValues,
} from "../../forms/schemas";
import { tValidation } from "../../i18n/validation";
import { UI } from "../../theme/theme";
import { requestResetLink } from "../Login/loginRoute";

/** Asks for an email with a link to a new password. */
export default function ForgotPasswordPage() {
  const { t } = useTranslation("login");
  const navigate = useNavigate();
  const { search, state } = useLocation();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: state?.email ?? "" },
    mode: "onTouched",
  });
  const { ref: emailRef, ...emailField } = register("email");

  const send = handleSubmit(async ({ email }) => {
    setSentTo(null);
    setError(null);
    const result = await requestResetLink(email);
    if (result.ok) setSentTo(email);
    else setError(result.error);
  });

  return (
    <AuthPage title={t("forgot.title")}>
      <AuthCard title={t("forgot.title")} subtitle={t("forgot.subtitle")}>
        <Stack component="form" onSubmit={send} noValidate spacing={2}>
          <TextField
            label={t("fields.email.label")}
            placeholder={t("fields.email.placeholder")}
            type="email"
            inputRef={emailRef}
            {...emailField}
            autoComplete="email"
            fullWidth
            error={!!errors.email}
            helperText={tValidation(t, errors.email?.message)}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <EmailIcon sx={{ color: UI.text3 }} />
                  </InputAdornment>
                ),
              },
            }}
          />

          {/* Names the address. The server does not say whether it knows it, so this is
              where somebody sees that they made a typo. */}
          {sentTo ? (
            <Alert severity="success" sx={{ borderRadius: 3 }}>
              <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>
                {t("forgot.sent", { email: sentTo })}
              </Typography>
              <Typography variant="body2" sx={{ mt: 1 }}>
                {t("forgot.notThere")}
              </Typography>
            </Alert>
          ) : null}
          {error ? (
            <Alert severity="error" sx={{ borderRadius: 3 }}>
              {error}
            </Alert>
          ) : null}

          <Button
            type="submit"
            variant="contained"
            size="large"
            disabled={isSubmitting}
          >
            {t(
              isSubmitting
                ? "forgot.sending"
                : sentTo
                  ? "forgot.sendAgain"
                  : "forgot.send",
            )}
          </Button>
        </Stack>

        <Link
          component="button"
          type="button"
          variant="body2"
          // Takes the place of this page, so that Back leads to where somebody came from.
          onClick={() =>
            navigate(`/login${search}`, {
              replace: true,
              state: { ...state, email: getValues("email") },
            })
          }
          underline="hover"
          sx={{ alignSelf: "flex-start", fontWeight: 700, py: 1 }}
        >
          {t("forgot.back")}
        </Link>
      </AuthCard>
    </AuthPage>
  );
}
