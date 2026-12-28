import i18n from "../i18n";

/** "4.5", or "4,5" for somebody who reads Indonesian. */
export const formatRating = (average: number) =>
  average.toLocaleString(i18n.language, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
