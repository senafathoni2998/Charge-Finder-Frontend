import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Box,
  Card,
  CardContent,
  MenuItem,
  Stack,
  TextField,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import { FormActions, PasswordField } from "../../../components";
import { UI } from "../../../theme/theme";
import {
  addUserFormSchema,
  type AddUserFormValues,
} from "../../../forms/schemas";
import { tValidation } from "../../../i18n/validation";

type AddUserFormCardProps = {
  serverError: string | null;
  onSubmit: (values: AddUserFormValues) => void | Promise<void>;
  onCancel: () => void;
};

const ROLES = ["user", "admin"] as const;

// Renders the user form card. Owns the form via react-hook-form + zodResolver.
export default function AddUserFormCard({
  serverError,
  onSubmit,
  onCancel,
}: AddUserFormCardProps) {
  const { t } = useTranslation("addUser");
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<AddUserFormValues>({
    resolver: zodResolver(addUserFormSchema),
    defaultValues: { name: "", email: "", role: "user", password: "", region: "" },
    mode: "onTouched",
  });

  const { ref: nameRef, ...nameField } = register("name");
  const { ref: emailRef, ...emailField } = register("email");
  const { ref: passwordRef, ...passwordField } = register("password");
  const { ref: regionRef, ...regionField } = register("region");

  return (
    <Card
      variant="outlined"
      sx={{
        borderRadius: 5,
        borderColor: UI.border2,
        background: UI.surface,
        boxShadow: "0 18px 50px rgba(10,10,16,0.10)",
        overflow: "hidden",
      }}
    >
      <Box sx={{ height: 8, background: UI.brandGradStrong }} />
      <CardContent sx={{ p: { xs: 2.25, sm: 3 } }}>
        <Stack
          component="form"
          onSubmit={handleSubmit((values) => onSubmit(values))}
          noValidate
          spacing={2}
        >
          <TextField
            label={t("form.fullName")}
            inputRef={nameRef}
            {...nameField}
            placeholder={t("form.fullNamePlaceholder")}
            fullWidth
            error={!!errors.name}
            helperText={tValidation(t, errors.name?.message)}
          />
          <TextField
            label={t("form.email")}
            type="email"
            inputRef={emailRef}
            {...emailField}
            placeholder={t("form.emailPlaceholder")}
            fullWidth
            error={!!errors.email}
            helperText={tValidation(t, errors.email?.message)}
          />
          <PasswordField
            label={t("form.password")}
            inputRef={passwordRef}
            {...passwordField}
            // Somebody else's, so the browser should not offer to keep it.
            autoComplete="off"
            error={!!errors.password}
            helperText={
              tValidation(t, errors.password?.message) ||
              t("password.hint", { ns: "common" })
            }
          />
          <Controller
            name="role"
            control={control}
            render={({ field }) => (
              <TextField
                {...field}
                label={t("form.role")}
                select
                fullWidth
                helperText={field.value === "admin" ? t("form.adminHelper") : null}
              >
                {ROLES.map((role) => (
                  <MenuItem key={role} value={role}>
                    {t(`roles.${role}`)}
                  </MenuItem>
                ))}
              </TextField>
            )}
          />
          <TextField
            label={t("form.region")}
            inputRef={regionRef}
            {...regionField}
            placeholder={t("form.regionPlaceholder")}
            fullWidth
          />

          <FormActions
            submitLabel={t("form.submit")}
            submittingLabel={t("form.submitting")}
            isSubmitting={isSubmitting}
            error={serverError}
            onCancel={onCancel}
          />
        </Stack>
      </CardContent>
    </Card>
  );
}
