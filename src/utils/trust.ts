import type { Station } from "../models/model";

/** What a trust score (0 to 100) says about a station, or null without enough reports. */
export const trustLevel = (
  score: number | null | undefined,
): "good" | "mixed" | "poor" | null => {
  if (score == null) return null;
  if (score >= 70) return "good";
  return score >= 40 ? "mixed" : "poor";
};

/** Whether drivers say that one cannot charge there. The same as isUnreliable on the server. */
export const isUnreliable = ({
  reportedBroken,
  trustScore,
}: Pick<Station, "reportedBroken" | "trustScore">): boolean =>
  Boolean(reportedBroken) || trustLevel(trustScore) === "poor";
