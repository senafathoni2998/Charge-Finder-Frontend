import { Chip } from "@mui/material";
import { UI } from "../theme/theme";

const TONES = {
  brand: { color: UI.brand, backgroundColor: UI.brandTint },
  good: { color: "#1B7A48", backgroundColor: "rgba(0,200,83,0.12)" },
  bad: { color: "#B3261E", backgroundColor: "rgba(244,67,54,0.12)" },
  muted: { color: UI.text2, backgroundColor: "rgba(10,10,16,0.06)" },
};

/** A word next to a name: "In use", "Admin". */
export default function Tag({
  label,
  tone = "muted",
}: {
  label: string;
  tone?: keyof typeof TONES;
}) {
  return (
    <Chip
      size="small"
      label={label}
      sx={{ fontWeight: 700, flexShrink: 0, ...TONES[tone] }}
    />
  );
}
