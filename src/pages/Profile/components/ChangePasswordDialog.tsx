import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Alert,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import { PasswordField, type BusyProps } from "../../../components";
import { UI } from "../../../theme/theme";
import { tValidation } from "../../../i18n/validation";
import { strengthLabel, toneChipSx } from "../../../utils/validate";
import {
  changePasswordFormSchema,
  type ChangePasswordValues,
} from "../../../forms/schemas";

type ChangePasswordDialogProps = {
  open: boolean;
  onClose: () => void;
  serverError: string | null;
  onDismissError: () => void;
  onSubmit: (values: ChangePasswordValues) => void | Promise<void>;
};

/** Changes the password. The page saves it and says what went wrong. */
export default function ChangePasswordDialog(props: ChangePasswordDialogProps) {
  const { t } = useTranslation("profile");
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={props.open}
      // Closed too soon, nobody sees how it went.
      onClose={busy ? undefined : props.onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby="change-password-title"
    >
      <DialogTitle id="change-password-title">
        {t("passwordDialog.title")}
      </DialogTitle>
      {/* Only there while open, so nothing typed stays behind. */}
      <ChangePasswordForm {...props} busy={busy} onBusy={setBusy} />
    </Dialog>
  );
}

function ChangePasswordForm({
  onClose,
  serverError,
  onDismissError,
  onSubmit,
  busy,
  onBusy,
}: ChangePasswordDialogProps & BusyProps) {
  const { t } = useTranslation("profile");
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordFormSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
    mode: "onTouched",
  });
  const { ref: currentRef, ...currentField } = register("currentPassword");
  const { ref: newRef, ...newField } = register("newPassword");
  const { ref: confirmRef, ...confirmField } = register("confirmPassword");
  const newPassword = useWatch({ control, name: "newPassword" });
  const { tone } = strengthLabel(newPassword);

  const submit = handleSubmit(async (values) => {
    onBusy(true);
    await onSubmit(values);
    onBusy(false);
  });

  return (
    <form
      noValidate
      onSubmit={submit}
      style={{ display: "contents" }}
    >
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
          <PasswordField
            label={t("passwordDialog.current")}
            inputRef={currentRef}
            {...currentField}
            autoComplete="current-password"
            error={!!errors.currentPassword}
            helperText={tValidation(t, errors.currentPassword?.message)}
          />
          <PasswordField
            label={t("passwordDialog.new")}
            inputRef={newRef}
            {...newField}
            autoComplete="new-password"
            error={!!errors.newPassword}
            helperText={
              tValidation(t, errors.newPassword?.message) ||
              t("password.hint", { ns: "common" })
            }
          />
          {newPassword ? (
            <Chip
              size="small"
              variant="outlined"
              label={t("passwordDialog.strength", {
                label: t(`passwordDialog.strengthLabels.${tone}`),
              })}
              sx={{
                alignSelf: "flex-start",
                color: UI.text,
                fontWeight: 700,
                ...toneChipSx(tone),
              }}
            />
          ) : null}
          <PasswordField
            label={t("passwordDialog.confirm")}
            inputRef={confirmRef}
            {...confirmField}
            autoComplete="new-password"
            error={!!errors.confirmPassword}
            helperText={tValidation(t, errors.confirmPassword?.message)}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={onClose} disabled={busy}>
          {t("actions.cancel", { ns: "common" })}
        </Button>
        <Button variant="contained" type="submit" disabled={busy}>
          {busy ? t("passwordDialog.saving") : t("passwordDialog.update")}
        </Button>
      </DialogActions>
    </form>
  );
}
