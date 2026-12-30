import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import { PasswordField, type BusyProps } from "../../../components";
import {
  changeEmailFormSchema,
  type ChangeEmailValues,
} from "../../../forms/schemas";
import { tValidation } from "../../../i18n/validation";
import { UI } from "../../../theme/theme";

type ChangeEmailDialogProps = {
  open: boolean;
  /** The address of the account now. */
  current: string | null;
  /** They also sign in with Google, which goes by that address. */
  hasGoogle?: boolean;
  onClose: () => void;
  serverError: string | null;
  onDismissError: () => void;
  onSubmit: (values: ChangeEmailValues) => void | Promise<void>;
};

/** Changes the address to sign in with. The page saves it and says what went wrong. */
export default function ChangeEmailDialog(props: ChangeEmailDialogProps) {
  const { t } = useTranslation("profile");
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={props.open}
      // Closed too soon, nobody sees how it went.
      onClose={busy ? undefined : props.onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby="change-email-title"
    >
      <DialogTitle id="change-email-title">{t("emailDialog.title")}</DialogTitle>
      {/* Only there while open, so nothing typed stays behind. */}
      <ChangeEmailForm {...props} busy={busy} onBusy={setBusy} />
    </Dialog>
  );
}

function ChangeEmailForm({
  current,
  hasGoogle,
  onClose,
  serverError,
  onDismissError,
  onSubmit,
  busy,
  onBusy,
}: ChangeEmailDialogProps & BusyProps) {
  const { t } = useTranslation("profile");
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ChangeEmailValues>({
    resolver: zodResolver(changeEmailFormSchema),
    defaultValues: { email: "", currentPassword: "" },
    mode: "onTouched",
  });
  const { ref: emailRef, ...emailField } = register("email");
  const { ref: passwordRef, ...passwordField } = register("currentPassword");

  const submit = handleSubmit(async (values) => {
    onBusy(true);
    await onSubmit(values);
    onBusy(false);
  });

  return (
    <form noValidate onSubmit={submit} style={{ display: "contents" }}>
      <DialogContent>
        <Stack spacing={2}>
          {serverError ? (
            <Alert
              severity="error"
              onClose={onDismissError}
              sx={{ borderRadius: 3 }}
            >
              {serverError}
            </Alert>
          ) : null}
          {current ? (
            <Typography variant="body2" sx={{ color: UI.text2, overflowWrap: "anywhere" }}>
              {t("emailDialog.current", { email: current })}
            </Typography>
          ) : null}
          <TextField
            label={t("emailDialog.new")}
            type="email"
            inputRef={emailRef}
            {...emailField}
            autoComplete="email"
            error={!!errors.email}
            helperText={
              tValidation(t, errors.email?.message) || t("emailDialog.hint")
            }
            fullWidth
          />
          {hasGoogle ? (
            <Typography variant="body2" sx={{ color: UI.text2 }}>
              {t("emailDialog.google")}
            </Typography>
          ) : null}
          <PasswordField
            label={t("passwordDialog.current")}
            inputRef={passwordRef}
            {...passwordField}
            autoComplete="current-password"
            error={!!errors.currentPassword}
            helperText={tValidation(t, errors.currentPassword?.message)}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={onClose} disabled={busy}>
          {t("actions.cancel", { ns: "common" })}
        </Button>
        <Button variant="contained" type="submit" disabled={busy}>
          {busy ? t("passwordDialog.saving") : t("emailDialog.title")}
        </Button>
      </DialogActions>
    </form>
  );
}
