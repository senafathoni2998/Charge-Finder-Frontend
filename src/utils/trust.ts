/** What a trust score (0 to 100) says about a station, or null without enough reports. */
export const trustLevel = (
  score: number | null | undefined,
): "good" | "mixed" | "poor" | null => {
  if (score == null) return null;
  if (score >= 70) return "good";
  return score >= 40 ? "mixed" : "poor";
};
