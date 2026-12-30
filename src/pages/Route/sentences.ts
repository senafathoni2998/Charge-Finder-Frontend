import type { TFunction } from "i18next";
import i18n from "../../i18n";
import type { Track } from "./guidance";
import type { Speech } from "./guide";

type T = TFunction<"route">;

/** "300 meter", "1,2 kilometer": the way somebody says it, not the way it is written. */
export const spokenDistance = (t: T, metres: number): string =>
  metres < 950
    ? t("voice.metres", { count: Math.max(50, Math.round(metres / 50) * 50) })
    : t("voice.kilometres", {
        value: (metres / 1000).toLocaleString(i18n.language || "id", {
          maximumFractionDigits: 1,
        }),
      });

/** What to say out loud. */
export const sentenceFor = (t: T, speech: Speech, { turns }: Track): string => {
  switch (speech.kind) {
    case "asking":
      return t("voice.asking");
    case "found":
      return t("voice.found");
    case "early":
      return t("voice.early", {
        distance: spokenDistance(t, speech.metres),
        sentence: turns[speech.turn].early,
      });
    case "after":
      return turns[speech.turn].after;
    default:
      return turns[speech.turn].now;
  }
};
