import { useState } from "react";
import { Alert, Button, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { setStationClosed } from "../../../api/adminStations";
import { SectionCard } from "../../../components";
import { UI } from "../../../theme/theme";
import type { Station } from "../types";

/** All that an admin can change about a real station. Not one that is closed or gone at the source. */
export default function CloseStation({
  station: { id, status, closedByAdmin, source },
  onChanged,
}: {
  station: Station;
  onChanged: () => Promise<void>;
}) {
  const { t } = useTranslation("stationDetail");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (source?.gone || (status === "OFFLINE" && !closedByAdmin)) return null;

  const handleClick = async () => {
    setBusy(true);
    setError(null);
    const answer = await setStationClosed(id, !closedByAdmin);
    if (answer.ok) await onChanged();
    else setError(answer.error ?? t("page.couldNotChange"));
    setBusy(false);
  };

  return (
    <SectionCard title={t("admin.title")}>
      <Typography variant="body2" sx={{ color: UI.text2 }}>
        {t(closedByAdmin ? "admin.closed" : "admin.about")}
      </Typography>
      {error ? <Alert severity="error">{error}</Alert> : null}
      <Button
        variant="outlined"
        disabled={busy}
        onClick={() => void handleClick()}
        sx={{ alignSelf: "flex-start" }}
      >
        {t(closedByAdmin ? "admin.open" : "admin.close")}
      </Button>
    </SectionCard>
  );
}
