import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, useNavigate, useParams } from "react-router";
import { fetchStationById } from "../../api/stations";
import { LoadError } from "../../components";
import type { StationFormValues } from "../../forms/schemas";
import { useRequest } from "../../hooks/useRequest";
import type { Station } from "../../models/model";
import { resolveAssetUrl } from "../../utils/assets";
import { isReal } from "../../utils/stations";
import StationFormCard from "../AddStation/components/StationFormCard";
import type { StationPhotoChange } from "../AddStation/components/StationPhoto";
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

  const handleSubmit = async (
    station: Station,
    values: StationFormValues,
    photo: StationPhotoChange,
  ) => {
    setServerError(null);
    const answer = await updateStationRequest(station, values, photo);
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
          photoUrl={resolveAssetUrl(station.featuredImage)}
          serverError={serverError}
          onSubmit={(values, photo) => handleSubmit(station, values, photo)}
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
