/**
 * Client-side mirror of the server's booking-window rules
 * (`services/reservation-service.ts` RESERVATION_LIMITS).
 *
 * Duplicating rules is normally a smell, and it is exactly what went wrong with
 * ticket pricing — two implementations of one rule that drifted apart. The
 * difference here is that the server stays the authority: it re-validates every
 * window and rejects anything invalid. This copy exists only so the user finds
 * out before submitting instead of receiving a 422 with no field attached.
 *
 * Keep the constants identical to the server's. If they diverge, the failure mode
 * is a confusing rejection, not a wrong charge.
 */

export const RESERVATION_LIMITS = {
  MIN_DURATION_MS: 15 * 60 * 1000,
  MAX_DURATION_MS: 4 * 60 * 60 * 1000,
  MAX_LEAD_MS: 7 * 24 * 60 * 60 * 1000,
  PAST_GRACE_MS: 60 * 1000,
} as const;

/** Offered durations, all inside the server's 15min–4h band. */
export const DURATION_OPTIONS_MINUTES = [30, 60, 120, 240] as const;

export type ReservationWindowError =
  | "start-invalid"
  | "start-in-past"
  | "start-too-far"
  | "duration-too-short"
  | "duration-too-long";

export type ReservationWindowResult =
  | { ok: true; startTime: string; endTime: string }
  | { ok: false; reason: ReservationWindowError };

/**
 * Rounds up to the next `stepMinutes` boundary.
 *
 * A default of "right now" is never what someone wants — by the time they have
 * picked a connector it is already in the past — and the server rejects a start
 * more than a minute behind the clock.
 */
export const nextTimeSlot = (from: Date, stepMinutes = 30): Date => {
  const slot = new Date(from);
  slot.setSeconds(0, 0);
  const remainder = slot.getMinutes() % stepMinutes;
  slot.setMinutes(slot.getMinutes() + (stepMinutes - remainder || stepMinutes));
  return slot;
};

/**
 * Formats a Date for an `<input type="datetime-local">`, which expects LOCAL
 * wall-clock time with no zone. `toISOString()` would silently shift the value by
 * the user's UTC offset — in Jakarta that is 7 hours, so a 09:00 booking would
 * render as 02:00.
 */
export const toDateTimeLocalValue = (date: Date): string => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
};

export const buildReservationWindow = ({
  startLocal,
  durationMinutes,
  now = new Date(),
}: {
  /** The raw value of a datetime-local input, i.e. local wall-clock time. */
  startLocal: string;
  durationMinutes: number;
  now?: Date;
}): ReservationWindowResult => {
  const start = new Date(startLocal);
  if (!startLocal || !Number.isFinite(start.getTime())) {
    return { ok: false, reason: "start-invalid" };
  }

  const durationMs = durationMinutes * 60 * 1000;
  if (!Number.isFinite(durationMs) || durationMs < RESERVATION_LIMITS.MIN_DURATION_MS) {
    return { ok: false, reason: "duration-too-short" };
  }
  if (durationMs > RESERVATION_LIMITS.MAX_DURATION_MS) {
    return { ok: false, reason: "duration-too-long" };
  }

  const startMs = start.getTime();
  const nowMs = now.getTime();

  if (startMs < nowMs - RESERVATION_LIMITS.PAST_GRACE_MS) {
    return { ok: false, reason: "start-in-past" };
  }
  if (startMs > nowMs + RESERVATION_LIMITS.MAX_LEAD_MS) {
    return { ok: false, reason: "start-too-far" };
  }

  // ISO on the wire: the server parses with isISO8601().toDate(), and an
  // offset-less local string would be read as UTC.
  return {
    ok: true,
    startTime: start.toISOString(),
    endTime: new Date(startMs + durationMs).toISOString(),
  };
};
