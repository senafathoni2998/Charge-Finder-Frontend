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
  Chip,
  FormControlLabel,
  InputAdornment,
  Link,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import EmailIcon from "@mui/icons-material/Email";
import LocationCityIcon from "@mui/icons-material/LocationCity";
import LockIcon from "@mui/icons-material/Lock";
import PersonIcon from "@mui/icons-material/Person";
import { useTranslation } from "react-i18next";
import { PasswordField, PhotoPicker } from "../../../components";
import { usePhoto } from "../../../hooks/usePhoto";
import { UI } from "../../../theme/theme";
import { bringIntoView } from "../../../utils/scroll";
import { strengthLabel, toneChipSx } from "../../../utils/validate";
import { signupFormSchema, type SignupFormValues } from "../../../forms/schemas";
import { tValidation } from "../../../i18n/validation";

type SignupFormCardProps = {
  serverError: string | null;
  onDismissError: () => void;
  onSubmit: (
    values: SignupFormValues,
    opts: { remember: boolean; image: File | null },
  ) => void | Promise<void>;
  onNavigateToLogin: () => void;
};

// Renders the signup card. Owns the form via react-hook-form + zodResolver; the
// page provides the submit handler (API call + navigation) and any server error.
export default function SignupFormCard({
  serverError,
  onDismissError,
  onSubmit,
  onNavigateToLogin,
}: SignupFormCardProps) {
  const { t } = useTranslation("signup");
  const [remember, setRemember] = useState(true);
  const photo = usePhoto();

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<SignupFormValues>({
    resolver: zodResolver(signupFormSchema),
    defaultValues: { name: "", region: "", email: "", password: "", confirm: "" },
    mode: "onTouched",
  });

  const { ref: nameRef, ...nameField } = register("name");
  const { ref: regionRef, ...regionField } = register("region");
  const { ref: emailRef, ...emailField } = register("email");
  const { ref: passwordRef, ...passwordField } = register("password");
  const { ref: confirmRef, ...confirmField } = register("confirm");

  const password = watch("password");
  const strength = strengthLabel(password);

  const submit = handleSubmit((values) =>
    onSubmit(values, { remember, image: photo.file }),
  );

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
              {t("card.title")}
            </Typography>
            <Typography sx={{ color: UI.text2, mt: 0.5 }}>
              {t("card.subtitle")}
            </Typography>
          </Box>

          <Stack component="form" onSubmit={submit} noValidate spacing={2}>
            <TextField
              placeholder={t("fields.name.placeholder")}
              label={t("fields.name.label")}
              inputRef={nameRef}
              {...nameField}
              autoComplete="name"
              fullWidth
              error={!!errors.name}
              helperText={tValidation(t, errors.name?.message)}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <PersonIcon sx={{ color: UI.text3 }} />
                    </InputAdornment>
                  ),
                },
              }}
            />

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

            <Box>
              <PasswordField
                label={t("fields.password.label")}
                inputRef={passwordRef}
                {...passwordField}
                autoComplete="new-password"
                error={!!errors.password}
                helperText={
                  tValidation(t, errors.password?.message) ||
                  t("password.hint", { ns: "common" })
                }
                startAdornment={
                  <InputAdornment position="start">
                    <LockIcon sx={{ color: UI.text3 }} />
                  </InputAdornment>
                }
              />
              {password ? (
                <Chip
                  size="small"
                  variant="outlined"
                  label={t("strength", {
                    label: t(`strengthLabels.${strength.tone}`),
                  })}
                  sx={{
                    mt: 1,
                    color: UI.text,
                    fontWeight: 700,
                    ...toneChipSx(strength.tone),
                  }}
                />
              ) : null}
            </Box>

            <PasswordField
              label={t("fields.confirm.label")}
              placeholder={t("fields.confirm.placeholder")}
              inputRef={confirmRef}
              {...confirmField}
              autoComplete="new-password"
              error={!!errors.confirm}
              helperText={tValidation(t, errors.confirm?.message)}
              startAdornment={
                <InputAdornment position="start">
                  <LockIcon sx={{ color: UI.text3 }} />
                </InputAdornment>
              }
            />

            <TextField
              placeholder={t("fields.region.placeholder")}
              label={t("fields.region.label")}
              inputRef={regionRef}
              {...regionField}
              autoComplete="address-level1"
              fullWidth
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <LocationCityIcon sx={{ color: UI.text3 }} />
                    </InputAdornment>
                  ),
                },
              }}
            />

            <PhotoPicker photo={photo} />

            {/* In a box of its own, as the stack takes away the margin that lines the
                checkbox up with the fields. */}
            <Box>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={remember}
                    onChange={(event) => setRemember(event.target.checked)}
                  />
                }
                label={t("rememberMe")}
                slotProps={{ typography: { variant: "body2" } }}
                sx={{ color: UI.text2 }}
              />
            </Box>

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
              disabled={isSubmitting || photo.preparing}
            >
              {isSubmitting ? t("submitting") : t("submit")}
            </Button>
          </Stack>

          <Typography variant="body2" sx={{ color: UI.text2 }}>
            {t("haveAccount")}{" "}
            <Link
              component="button"
              type="button"
              onClick={onNavigateToLogin}
              underline="hover"
              sx={{
                fontWeight: 700,
                verticalAlign: "baseline",
                // Easier to hit, without moving anything.
                p: 1,
                m: -1,
              }}
            >
              {t("signIn")}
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
