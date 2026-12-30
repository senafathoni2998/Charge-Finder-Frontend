import { useState } from "react";
import { Box, Stack } from "@mui/material";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { StationPhotoField } from "../../components";
import type { StationFormValues } from "../../forms/schemas";
import { useStationPhoto } from "../../hooks/usePhoto";
import { UI } from "../../theme/theme";
import { createStationRequest } from "./addStationRoute";
import StationFormCard from "./components/StationFormCard";
import StationHeader from "./components/StationHeader";
import { createEmptyStationDefaults } from "./stationFormUtils";

export default function AddStationPage() {
  const { t } = useTranslation("addStation");
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const [defaultValues] = useState(createEmptyStationDefaults);
  // A file is not something the form itself can hold.
  const photo = useStationPhoto();

  const handleSubmit = async (values: StationFormValues) => {
    setServerError(null);
    const result = await createStationRequest(values, photo.upload);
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
            photos={{
              hint: t("photo.hint"),
              field: <StationPhotoField photo={photo} />,
            }}
            notReady={photo.preparing}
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
