import { Chip, Stack } from "@mui/material";
import { useTranslation } from "react-i18next";
import { UI } from "../../../theme/theme";
import type { Station } from "../types";
import { SectionCard } from "../../../components";

/** What else there is at the station. Left out altogether when nothing is listed. */
export default function AmenitiesSection({
  station,
}: {
  station: Station | null;
}) {
  const { t } = useTranslation("stationDetail");
  if (!station?.amenities.length) return null;

  return (
    <SectionCard title={t("amenities.title")}>
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
        {station.amenities.map((amenity) => (
          <Chip
            key={amenity}
            label={amenity}
            sx={{
              borderRadius: 999,
              backgroundColor: "rgba(10,10,16,0.04)",
              border: `1px solid ${UI.border2}`,
              color: UI.text2,
              fontWeight: 750,
            }}
          />
        ))}
      </Stack>
    </SectionCard>
  );
}
