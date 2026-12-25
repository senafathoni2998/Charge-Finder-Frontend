import i18n from "../i18n";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export function minutesAgo(iso: string) {
  // Guard against a missing/malformed timestamp so the UI never renders "NaNm ago".
  if (!iso || typeof iso !== "string") return 0;
  const diffMs = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diffMs)) return 0;
  const m = Math.max(0, Math.round(diffMs / MINUTE_MS));
  return m;
}

/**
 * How long ago something happened, in the unit a person would pick: "5 menit
 * lalu", "2 jam lalu", "3 hari lalu".
 *
 * Returns "" when there is no usable timestamp, so the caller can leave the line
 * out rather than claim the data is fresh.
 */
export function formatTimeAgo(
  when: string | number | null | undefined,
  now: number = Date.now(),
): string {
  if (!when) return "";
  const then = new Date(when).getTime();
  if (Number.isNaN(then)) return "";

  const diffMs = Math.max(0, now - then);
  if (diffMs < MINUTE_MS) return i18n.t("timeAgo.justNow", { ns: "common" });
  if (diffMs < HOUR_MS) {
    return i18n.t("timeAgo.minutes", {
      ns: "common",
      count: Math.floor(diffMs / MINUTE_MS),
    });
  }
  if (diffMs < DAY_MS) {
    return i18n.t("timeAgo.hours", {
      ns: "common",
      count: Math.floor(diffMs / HOUR_MS),
    });
  }
  return i18n.t("timeAgo.days", {
    ns: "common",
    count: Math.floor(diffMs / DAY_MS),
  });
}

const toDate = (value: string | null | undefined): Date | null => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
};

/**
 * When something takes place: "Besok, 14.00–15.00", or "Sen, 28 Des, 09.00" for a
 * single moment further away. Returns "" when there is no usable time.
 */
export function formatSlot(
  from: string | null | undefined,
  to?: string | null,
  now: Date = new Date(),
): string {
  const start = toDate(from);
  if (!start) return "";
  const language = i18n.language || "id";
  const midnight = (date: Date) => new Date(date).setHours(0, 0, 0, 0);
  const days = Math.round((midnight(start) - midnight(now)) / DAY_MS);
  const day =
    Math.abs(days) <= 1
      ? new Intl.RelativeTimeFormat(language, { numeric: "auto" }).format(days, "day")
      : start.toLocaleDateString(language, {
          weekday: "short",
          day: "numeric",
          month: "short",
        });
  const time = (date: Date) =>
    date.toLocaleTimeString(language, { hour: "2-digit", minute: "2-digit" });
  const end = toDate(to);
  const hours = end ? `${time(start)}–${time(end)}` : time(start);
  return `${day.charAt(0).toUpperCase()}${day.slice(1)}, ${hours}`;
}
