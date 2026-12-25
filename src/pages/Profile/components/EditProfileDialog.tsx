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
} from "@mui/material";
import { useTranslation } from "react-i18next";
import { PhotoPicker, type BusyProps } from "../../../components";
import { usePhoto } from "../../../hooks/usePhoto";
import { tValidation } from "../../../i18n/validation";
import {
  editProfileFormSchema,
  editProfileWithRegionSchema,
  type EditProfileValues,
} from "../../../forms/schemas";

type EditProfileDialogProps = {
  open: boolean;
  onClose: () => void;
  email: string | null;
  initialName: string;
  initialRegion: string;
  avatarUrl?: string | null;
  serverError: string | null;
  onDismissError: () => void;
  onSubmit: (
    values: EditProfileValues,
    image: File | null,
  ) => void | Promise<void>;
};

/** Edits the profile. The page saves it and says what went wrong. */
export default function EditProfileDialog(props: EditProfileDialogProps) {
  const { t } = useTranslation("profile");
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={props.open}
      // Closed too soon, nobody sees how it went.
      onClose={busy ? undefined : props.onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby="edit-profile-title"
    >
      <DialogTitle id="edit-profile-title">{t("editDialog.title")}</DialogTitle>
      {/* Only there while open, so it starts from the profile every time. */}
      <EditProfileForm {...props} busy={busy} onBusy={setBusy} />
    </Dialog>
  );
}

function EditProfileForm({
  onClose,
  email,
  initialName,
  initialRegion,
  avatarUrl,
  serverError,
  onDismissError,
  onSubmit,
  busy,
  onBusy,
}: EditProfileDialogProps & BusyProps) {
  const { t } = useTranslation("profile");
  const photo = usePhoto();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<EditProfileValues>({
    resolver: zodResolver(
      initialRegion ? editProfileWithRegionSchema : editProfileFormSchema,
    ),
    defaultValues: { name: initialName, region: initialRegion },
  });
  const { ref: nameRef, ...nameField } = register("name");
  const { ref: regionRef, ...regionField } = register("region");

  const submit = handleSubmit(async (values) => {
    onBusy(true);
    await onSubmit(values, photo.file);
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
          <PhotoPicker current={avatarUrl} photo={photo} />
          <TextField
            label={t("editDialog.fullName")}
            inputRef={nameRef}
            {...nameField}
            autoComplete="name"
            fullWidth
            required
            error={!!errors.name}
            helperText={tValidation(t, errors.name?.message)}
          />
          <TextField
            label={t("editDialog.email")}
            value={email || ""}
            fullWidth
            disabled
          />
          <TextField
            label={t("editDialog.region")}
            inputRef={regionRef}
            {...regionField}
            fullWidth
            placeholder={t("editDialog.regionPlaceholder")}
            error={!!errors.region}
            helperText={
              tValidation(t, errors.region?.message) ||
              t("editDialog.regionHelper")
            }
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={onClose} disabled={busy}>
          {t("actions.cancel", { ns: "common" })}
        </Button>
        <Button
          variant="contained"
          type="submit"
          disabled={busy || photo.preparing}
        >
          {busy ? t("editDialog.saving") : t("editDialog.save")}
        </Button>
      </DialogActions>
    </form>
  );
}
