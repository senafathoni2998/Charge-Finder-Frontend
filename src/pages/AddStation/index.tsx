import { useState } from "react";
import { Box, Stack } from "@mui/material";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import type { StationFormValues } from "../../forms/schemas";
import { UI } from "../../theme/theme";
import { createStationRequest } from "./addStationRoute";
import StationFormCard from "./components/StationFormCard";
import StationHeader from "./components/StationHeader";
import type { StationPhotoChange } from "./components/StationPhoto";
import { createEmptyStationDefaults } from "./stationFormUtils";

export default function AddStationPage() {
  const { t } = useTranslation("addStation");
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const [defaultValues] = useState(createEmptyStationDefaults);

  const handleSubmit = async (
    values: StationFormValues,
    photo: StationPhotoChange,
  ) => {
    setServerError(null);
    const result = await createStationRequest(values, photo.file);
    if (result.ok) {
      navigate("/admin", { state: { saved: values.name.trim() } });
      return;
    }
    setServerError(result.error ?? null);
  };

  return (
    <Box
      sx={{
        backgroundColor: UI.bg,
        px: { xs: 2, md: 3 },
        py: { xs: 2.5, md: 4 },
      }}
    >
      <Box sx={{ maxWidth: 900, mx: "auto" }}>
        <Stack spacing={2.5}>
          <StationHeader />
          <StationFormCard
            defaultValues={defaultValues}
            serverError={serverError}
            onSubmit={handleSubmit}
            onCancel={() => navigate("/admin")}
            submitLabel={t("actions.createStation")}
            submittingLabel={t("actions.creating")}
          />
        </Stack>
      </Box>
    </Box>
  );
}
