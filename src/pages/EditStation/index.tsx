import { useCallback, useState } from "react";
import { Button } from "@mui/material";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { fetchStationById } from "../../api/stations";
import { LoadError } from "../../components";
import type { StationFormValues } from "../../forms/schemas";
import { useRequest } from "../../hooks/useRequest";
import type { Station } from "../../models/model";
import { isReal } from "../../utils/stations";
import StationFormCard from "../AddStation/components/StationFormCard";
import EditStationHeader from "./components/EditStationHeader";
import EditStationLayout from "./components/EditStationLayout";
import EditStationLoadingState from "./components/EditStationLoadingState";
import EditStationNotFoundState from "./components/EditStationNotFoundState";
import { updateStationRequest } from "./editStationRoute";
import { buildEditStationDefaults } from "./utils";

export default function EditStationPage() {
  const { t } = useTranslation("editStation");
  const navigate = useNavigate();
  const { stationId = "" } = useParams();
  const [serverError, setServerError] = useState<string | null>(null);

  const load = useCallback(
    (signal?: AbortSignal) =>
      fetchStationById(stationId, { signal, fresh: true }),
    [stationId],
  );
  const { result, reload } = useRequest(load);

  const handleBack = () => navigate("/admin");

  const handleSubmit = async (station: Station, values: StationFormValues) => {
    setServerError(null);
    const answer = await updateStationRequest(station, values);
    if (answer.ok) {
      navigate("/admin", { state: { saved: values.name.trim() } });
      return;
    }
    setServerError(answer.error ?? null);
  };

  if (!result) {
    return (
      <EditStationLayout>
        <EditStationLoadingState />
      </EditStationLayout>
    );
  }

  const { station, notFound, error } = result;
  // Its data comes from Open Charge Map. What an admin can do is on its own page.
  if (station && isReal(station)) {
    return <Navigate to={`/station/${station.id}`} replace />;
  }
  if (station) {
    return (
      <EditStationLayout>
        <EditStationHeader />
        <StationFormCard
          key={station.id}
          defaultValues={buildEditStationDefaults(station)}
          photos={{
            hint: t("photos.hint"),
            field: (
              <Button
                component={Link}
                to={`/station/${station.id}`}
                // Going there from here would lose what was typed.
                target="_blank"
                variant="outlined"
                size="small"
                endIcon={<OpenInNewIcon />}
              >
                {t("photos.open")}
              </Button>
            ),
          }}
          serverError={serverError}
          onSubmit={(values) => handleSubmit(station, values)}
          onCancel={handleBack}
          submitLabel={t("form.submit")}
          submittingLabel={t("form.submitting")}
        />
      </EditStationLayout>
    );
  }

  return (
    <EditStationLayout>
      {error && !notFound ? (
        <>
          <EditStationHeader />
          <LoadError message={error} onRetry={() => void reload()} />
        </>
      ) : (
        <EditStationNotFoundState onBack={handleBack} />
      )}
    </EditStationLayout>
  );
}
