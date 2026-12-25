import { useState, type ReactNode } from "react";
import {
  Controller,
  useFieldArray,
  useForm,
  type DefaultValues,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Box,
  Button,
  Card,
  CardContent,
  Divider,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import { useTranslation } from "react-i18next";
import { FormActions } from "../../../components";
import {
  stationFormSchema,
  type StationFormValues,
} from "../../../forms/schemas";
import { usePhoto } from "../../../hooks/usePhoto";
import { tValidation } from "../../../i18n/validation";
import { UI } from "../../../theme/theme";
import { createDefaultConnector } from "../stationFormUtils";
import ConnectorFields from "./ConnectorFields";
import LocationFields from "./LocationFields";
import PricingFields from "./PricingFields";
import StationPhoto, { type StationPhotoChange } from "./StationPhoto";

type StationFormCardProps = {
  defaultValues: DefaultValues<StationFormValues>;
  /** The photo that the station has now. */
  photoUrl?: string | null;
  serverError: string | null;
  onSubmit: (
    values: StationFormValues,
    photo: StationPhotoChange,
  ) => Promise<void>;
  onCancel: () => void;
  submitLabel: string;
  submittingLabel: string;
};

const STATUSES = ["AVAILABLE", "BUSY", "OFFLINE"] as const;

function FormSection({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Stack component="section" spacing={2}>
      <Stack
        direction="row"
        sx={{ alignItems: "center", justifyContent: "space-between" }}
      >
        <Typography component="h2" sx={{ fontWeight: 800, color: UI.text }}>
          {title}
        </Typography>
        {action}
      </Stack>
      {children}
    </Stack>
  );
}

/** Everything there is to say about a station. Adding and editing one both use it. */
export default function StationFormCard({
  defaultValues,
  photoUrl,
  serverError,
  onSubmit,
  onCancel,
  submitLabel,
  submittingLabel,
}: StationFormCardProps) {
  const { t } = useTranslation("addStation");
  const form = useForm<StationFormValues>({
    resolver: zodResolver(stationFormSchema),
    defaultValues,
  });
  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = form;
  const connectors = useFieldArray({ control, name: "connectors" });
  // A file is not something react-hook-form can hold. This is wide enough for the top
  // of the station page on a large screen.
  const photo = usePhoto(1600);
  const [removed, setRemoved] = useState(false);

  const submit = handleSubmit((values) =>
    onSubmit(values, { file: photo.file, remove: removed && !photo.file }),
  );
  const handleRemovePhoto = () => {
    photo.clear();
    setRemoved(Boolean(photoUrl));
  };

  const { ref: nameRef, ...nameField } = register("name");
  const { ref: amenitiesRef, ...amenitiesField } = register("amenities");
  const { ref: notesRef, ...notesField } = register("notes");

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
          noValidate
          onSubmit={submit}
          spacing={2.5}
          divider={<Divider sx={{ borderColor: UI.border2 }} />}
        >
          <FormSection title={t("sections.basics")}>
            <Box
              sx={{
                display: "grid",
                gap: 2,
                gridTemplateColumns: { sm: "2fr 1fr" },
              }}
            >
              <TextField
                label={t("fields.name")}
                inputRef={nameRef}
                {...nameField}
                placeholder={t("fields.namePlaceholder")}
                error={!!errors.name}
                helperText={tValidation(t, errors.name?.message)}
                fullWidth
              />
              <Controller
                name="status"
                control={control}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label={t("fields.status")}
                    select
                    fullWidth
                  >
                    {STATUSES.map((status) => (
                      <MenuItem key={status} value={status}>
                        {t(`status.${status.toLowerCase()}`, { ns: "common" })}
                      </MenuItem>
                    ))}
                  </TextField>
                )}
              />
            </Box>
          </FormSection>

          <FormSection title={t("sections.location")}>
            <LocationFields form={form} />
          </FormSection>

          <FormSection title={t("sections.connectors")}>
            {connectors.fields.map((connector, index) => (
              <ConnectorFields
                key={connector.id}
                form={form}
                index={index}
                onRemove={
                  connectors.fields.length > 1
                    ? () => connectors.remove(index)
                    : undefined
                }
              />
            ))}
            <Button
              variant="outlined"
              size="small"
              startIcon={<AddIcon />}
              onClick={() => connectors.append(createDefaultConnector())}
              sx={{ alignSelf: "flex-start" }}
            >
              {t("connectors.add")}
            </Button>
          </FormSection>

          <FormSection title={t("sections.pricing")}>
            <PricingFields form={form} />
          </FormSection>

          <FormSection title={t("sections.more")}>
            <TextField
              label={t("fields.amenities")}
              inputRef={amenitiesRef}
              {...amenitiesField}
              helperText={t("fields.amenitiesHelper")}
              fullWidth
            />
            <TextField
              label={t("fields.notes")}
              inputRef={notesRef}
              {...notesField}
              multiline
              minRows={2}
              fullWidth
            />
            <StationPhoto
              current={removed ? null : photoUrl}
              photo={photo}
              onRemove={handleRemovePhoto}
            />
          </FormSection>

          <FormActions
            submitLabel={submitLabel}
            submittingLabel={submittingLabel}
            isSubmitting={isSubmitting}
            notReady={photo.preparing}
            error={serverError}
            onCancel={onCancel}
          />
        </Stack>
      </CardContent>
    </Card>
  );
}
