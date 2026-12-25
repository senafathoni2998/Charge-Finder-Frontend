import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  FormControlLabel,
  InputAdornment,
  Link,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import EmailIcon from "@mui/icons-material/Email";
import LockIcon from "@mui/icons-material/Lock";
import { useTranslation } from "react-i18next";
import { PasswordField } from "../../../components";
import { UI } from "../../../theme/theme";
import { bringIntoView } from "../../../utils/scroll";
import { loginSchema, type LoginValues } from "../../../forms/schemas";
import { tValidation } from "../../../i18n/validation";

type LoginFormCardProps = {
  defaultEmail: string;
  /** Why the person has to sign in, when they did not come here by themselves. */
  notice: string | null;
  serverError: string | null;
  onDismissError: () => void;
  onSubmit: (values: LoginValues, remember: boolean) => void | Promise<void>;
  onNavigateToSignup: () => void;
};

// Renders the login card. Owns the form via react-hook-form + zodResolver; the
// page provides the submit handler (API call + navigation) and any server error.
export default function LoginFormCard({
  defaultEmail,
  notice,
  serverError,
  onDismissError,
  onSubmit,
  onNavigateToSignup,
}: LoginFormCardProps) {
  const { t } = useTranslation("login");
  const [remember, setRemember] = useState(true);
  const [forgot, setForgot] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    // A password field is never prefilled — there is no legitimate default.
    defaultValues: { email: defaultEmail, password: "" },
    mode: "onTouched",
  });

  const { ref: emailRef, ...emailField } = register("email");
  const { ref: passwordRef, ...passwordField } = register("password");

  const submit = handleSubmit((values) => onSubmit(values, remember));

  return (
    <Card
      variant="outlined"
      sx={{
        borderRadius: 5,
        borderColor: UI.border2,
        background: UI.surface,
        boxShadow: "0 18px 50px rgba(10,10,16,0.12)",
        overflow: "hidden",
      }}
    >
      <Box
        sx={{
          height: 10,
          background: UI.brandGradStrong,
        }}
      />
      <CardContent sx={{ p: { xs: 2.25, sm: 3 } }}>
        <Stack spacing={2.5}>
          <Box>
            <Typography
              component="h1"
              sx={{
                fontWeight: 900,
                color: UI.text,
                fontSize: { xs: 24, sm: 26 },
                lineHeight: 1.15,
              }}
            >
              {t("heading.title")}
            </Typography>
            <Typography sx={{ color: UI.text2, mt: 0.5 }}>
              {t("heading.subtitle")}
            </Typography>
          </Box>

          {notice ? (
            <Alert severity="info" sx={{ borderRadius: 3 }}>
              {notice}
            </Alert>
          ) : null}

          <Stack component="form" onSubmit={submit} noValidate spacing={2}>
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

            <PasswordField
              label={t("fields.password.label")}
              placeholder={t("fields.password.placeholder")}
              inputRef={passwordRef}
              {...passwordField}
              autoComplete="current-password"
              error={!!errors.password}
              helperText={tValidation(t, errors.password?.message)}
              startAdornment={
                <InputAdornment position="start">
                  <LockIcon sx={{ color: UI.text3 }} />
                </InputAdornment>
              }
            />

            <Stack
              direction="row"
              sx={{
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                columnGap: 2,
              }}
            >
              <FormControlLabel
                control={
                  <Checkbox
                    checked={remember}
                    onChange={(event) => setRemember(event.target.checked)}
                  />
                }
                label={t("actions.rememberMe")}
                slotProps={{ typography: { variant: "body2" } }}
                sx={{ color: UI.text2, mr: 0 }}
              />
              <Link
                component="button"
                type="button"
                variant="body2"
                onClick={() => setForgot(true)}
                underline="hover"
                sx={{ color: UI.text2, fontWeight: 700, py: 1 }}
              >
                {t("actions.forgotPassword")}
              </Link>
            </Stack>

            {forgot ? (
              <Alert severity="info" sx={{ borderRadius: 3 }}>
                {t("resetUnavailable")}
              </Alert>
            ) : null}

            {serverError ? (
              <Alert
                ref={bringIntoView}
                severity="error"
                onClose={onDismissError}
                sx={{ borderRadius: 3 }}
              >
                {serverError}
              </Alert>
            ) : null}

            <Button
              type="submit"
              variant="contained"
              size="large"
              disabled={isSubmitting}
            >
              {isSubmitting ? t("actions.signingIn") : t("actions.signIn")}
            </Button>
          </Stack>

          <Typography variant="body2" sx={{ color: UI.text2 }}>
            {t("signup.prompt")}{" "}
            <Link
              component="button"
              type="button"
              onClick={onNavigateToSignup}
              underline="hover"
              sx={{
                fontWeight: 700,
                verticalAlign: "baseline",
                // Easier to hit, without moving anything.
                p: 1,
                m: -1,
              }}
            >
              {t("signup.cta")}
            </Link>
          </Typography>

          <Typography variant="caption" sx={{ color: UI.text2 }}>
            {t("terms")}
          </Typography>
        </Stack>
      </CardContent>
    </Card>
  );
}
