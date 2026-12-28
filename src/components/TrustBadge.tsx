import { Chip, Tooltip } from "@mui/material";
import { useTranslation } from "react-i18next";

import { UI } from "../theme/theme";
import { trustLevel } from "../utils/trust";

// Bands, not a gradient: a 71 and a 79 are not meaningfully different given the
// sample sizes involved, and a continuous colour ramp would imply a precision
// the score does not have.
const TONES = {
  good: { bg: "rgba(0,200,83,0.12)", fg: "#1B7A48" },
  mixed: { bg: "rgba(255,193,7,0.16)", fg: "#8A6108" },
  poor: { bg: "rgba(244,67,54,0.12)", fg: "#B3261E" },
};
const UNSURE = { bg: "rgba(10,10,16,0.05)", fg: UI.text3 };

type TrustBadgeProps = {
  score?: number | null;
  sampleCount?: number;
  /** More drivers could not charge there in the last week than could. */
  broken?: boolean;
  size?: "small" | "medium";
};

/**
 * Crowdsourced "does this actually work" signal.
 *
 * The whole reason this exists is that `availablePorts` only moves when someone
 * charges through this app, so the availability on the map is fiction for any
 * station with other traffic.
 *
 * It renders FOUR distinct states, and keeping them distinct is the point:
 *
 *   - no reports at all      -> nothing is shown
 *   - failing this week      -> just that, whatever the score of the last two months
 *   - some reports, too few  -> the count, explicitly labelled as not enough
 *   - enough reports         -> the score
 *
 * Collapsing "too few" into either neighbour is the failure mode. Showing a
 * number from two reports looks exactly as authoritative as one from two hundred,
 * and a confident wrong answer sends someone to a charger that does not work.
 * Showing nothing hides evidence the user could weigh for themselves.
 */
export default function TrustBadge({
  score,
  sampleCount = 0,
  broken = false,
  size = "small",
}: TrustBadgeProps) {
  const { t } = useTranslation("common");

  if (score == null && sampleCount <= 0) {
    return null;
  }

  const level = broken ? "poor" : trustLevel(score);
  const tone = level ? TONES[level] : UNSURE;

  const [label, tooltip] = broken
    ? [t("trust.broken"), t("trust.brokenExplain")]
    : level
      ? [t("trust.score", { score }), t("trust.explain", { count: sampleCount })]
      : [t("trust.tooFew", { count: sampleCount }), t("trust.tooFewExplain")];

  return (
    <Tooltip title={tooltip}>
      <Chip
        size={size}
        label={label}
        // The tooltip is mouse-only, so the same explanation is the accessible
        // name — otherwise a screen-reader user gets a bare percentage with no
        // indication of how much evidence is behind it.
        aria-label={`${label}. ${tooltip}`}
        sx={{
          borderRadius: 999,
          fontWeight: 750,
          backgroundColor: tone.bg,
          color: tone.fg,
        }}
      />
    </Tooltip>
  );
}
