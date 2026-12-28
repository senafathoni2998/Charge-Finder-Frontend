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

/** How long a drive takes: "48 menit", "9 jam 25 menit". Past an hour in fives. */
export const formatDrive = (minutes: number): string => {
  const whole =
    minutes < 59.5 ? Math.max(1, Math.round(minutes)) : Math.round(minutes / 5) * 5;
  const unit = (count: number, name: "hours" | "minutes") =>
    count ? i18n.t(`drive.${name}`, { ns: "common", count }) : "";
  return [unit(Math.floor(whole / 60), "hours"), unit(whole % 60, "minutes")]
    .filter(Boolean)
    .join(" ");
};

/** The time on a clock, today: "14.35". "" when there is none. */
export const formatClock = (value: string | null | undefined): string =>
  toDate(value)?.toLocaleTimeString(i18n.language || "id", {
    hour: "2-digit",
    minute: "2-digit",
  }) ?? "";

const toDate = (value: string | null | undefined): Date | null => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
};

/** A day somebody wrote down, wherever this is read: "12 November 2026". */
export const formatDay = (day: string | null | undefined): string => {
  const date = toDate(day);
  return date
    ? new Intl.DateTimeFormat(i18n.language || "id", {
        dateStyle: "long",
        timeZone: "UTC",
      }).format(date)
    : "";
};

/** A month to look at: "Desember 2026". */
export const formatMonth = (month: Date): string =>
  new Intl.DateTimeFormat(i18n.language || "id", {
    month: "long",
    year: "numeric",
  }).format(month);

/**
 * When something took place, in full, for something people keep: "27 Desember 2026
 * 10.00–10.45". Returns "" when there is no usable time.
 */
export function formatPeriod(
  from: string | null | undefined,
  to: string | null | undefined,
): string {
  const [start, end] = [toDate(from), toDate(to)];
  const format = new Intl.DateTimeFormat(i18n.language || "id", {
    dateStyle: "long",
    timeStyle: "short",
  });
  if (start && end && start <= end) return format.formatRange(start, end);
  const only = end ?? start;
  return only ? format.format(only) : "";
}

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
