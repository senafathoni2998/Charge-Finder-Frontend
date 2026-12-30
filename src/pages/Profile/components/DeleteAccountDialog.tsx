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
  Typography,
} from "@mui/material";
import DownloadIcon from "@mui/icons-material/Download";
import { useTranslation } from "react-i18next";
import { PasswordField, type BusyProps } from "../../../components";
import {
  deleteAccountFormSchema,
  type DeleteAccountValues,
} from "../../../forms/schemas";
import { tValidation } from "../../../i18n/validation";
import { UI } from "../../../theme/theme";

/** How something went, to be shown in an alert. */
export type Outcome = { text: string; severity: "success" | "error" };

type DeleteAccountDialogProps = {
  open: boolean;
  onClose: () => void;
  serverError: string | null;
  onDismissError: () => void;
  /** Saves a copy of their data. The dialog says how that went. */
  onDownload: () => Promise<Outcome>;
  onSubmit: (currentPassword: string) => void | Promise<void>;
};

/** Asks for the password before the account goes for good. The page does the rest. */
export default function DeleteAccountDialog(props: DeleteAccountDialogProps) {
  const { t } = useTranslation("profile");
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={props.open}
      // Closed too soon, nobody sees how it went.
      onClose={busy ? undefined : props.onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby="delete-account-title"
    >
      <DialogTitle id="delete-account-title">{t("deleteDialog.title")}</DialogTitle>
      {/* Only there while open, so nothing typed stays behind. */}
      <DeleteAccountForm {...props} busy={busy} onBusy={setBusy} />
    </Dialog>
  );
}

function DeleteAccountForm({
  onClose,
  serverError,
  onDismissError,
  onDownload,
  onSubmit,
  busy,
  onBusy,
}: DeleteAccountDialogProps & BusyProps) {
  const { t } = useTranslation("profile");
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<DeleteAccountValues>({
    resolver: zodResolver(deleteAccountFormSchema),
    defaultValues: { currentPassword: "" },
    mode: "onTouched",
  });
  const { ref: passwordRef, ...passwordField } = register("currentPassword");
  const [downloading, setDownloading] = useState(false);
  const [copy, setCopy] = useState<Outcome | null>(null);

  const download = async () => {
    setCopy(null);
    setDownloading(true);
    setCopy(await onDownload());
    setDownloading(false);
  };

  const submit = handleSubmit(async ({ currentPassword }) => {
    onBusy(true);
    await onSubmit(currentPassword);
    onBusy(false);
  });

  return (
    <form noValidate onSubmit={submit} style={{ display: "contents" }}>
      <DialogContent>
        <Stack spacing={2}>
          {serverError ? (
            <Alert severity="error" onClose={onDismissError} sx={{ borderRadius: 3 }}>
              {serverError}
            </Alert>
          ) : null}
          <Typography variant="body2" sx={{ color: UI.text2 }}>
            {t("deleteDialog.goes")}
          </Typography>
          <Typography variant="body2" sx={{ color: UI.text2 }}>
            {t("deleteDialog.stays")}
          </Typography>
          <Button
            variant="outlined"
            startIcon={<DownloadIcon />}
            onClick={() => void download()}
            disabled={busy || downloading}
            sx={{ alignSelf: "flex-start" }}
          >
            {t("deleteDialog.copyFirst")}
          </Button>
          {copy ? (
            <Alert severity={copy.severity} sx={{ borderRadius: 3 }}>
              {copy.text}
            </Alert>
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
        {/* Not while their copy is still on its way. */}
        <Button
          variant="contained"
          color="error"
          type="submit"
          disabled={busy || downloading}
        >
          {busy ? t("deleteDialog.deleting") : t("account.delete")}
        </Button>
      </DialogActions>
    </form>
  );
}
