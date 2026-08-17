import { describe, it, expect } from 'vitest';
import {
    RESERVATION_LIMITS,
    buildReservationWindow,
    nextTimeSlot,
    toDateTimeLocalValue,
} from '../reservationWindow';

// A fixed "now" so nothing here depends on when the suite runs.
const NOW = new Date('2026-08-12T10:00:00.000Z');

// datetime-local values are LOCAL wall-clock. Building them from the test's own
// local offset keeps these assertions correct in any timezone the suite runs in.
const localValue = (offsetMs: number) =>
    toDateTimeLocalValue(new Date(NOW.getTime() + offsetMs));

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

describe('reservation window', () => {
    describe('buildReservationWindow', () => {
        it('produces an ISO window for a valid request', () => {
            const result = buildReservationWindow({
                startLocal: localValue(2 * HOUR),
                durationMinutes: 60,
                now: NOW,
            });

            expect(result.ok).toBe(true);
            if (!result.ok) return;
            // The wire format must be ISO: the server parses with
            // isISO8601().toDate(), and an offset-less local string reads as UTC.
            expect(result.startTime).toMatch(/Z$/);
            expect(
                new Date(result.endTime).getTime() -
                    new Date(result.startTime).getTime()
            ).toBe(HOUR);
        });

        it('rejects a start in the past', () => {
            const result = buildReservationWindow({
                startLocal: localValue(-10 * MINUTE),
                durationMinutes: 60,
                now: NOW,
            });

            expect(result).toEqual({ ok: false, reason: 'start-in-past' });
        });

        // The server allows a minute of clock skew; matching it here stops the UI
        // rejecting a window the server would happily accept.
        it('allows the same one-minute skew the server does', () => {
            const result = buildReservationWindow({
                startLocal: localValue(-30_000),
                durationMinutes: 60,
                now: NOW,
            });

            expect(result.ok).toBe(true);
        });

        it('rejects a start beyond the seven-day lead limit', () => {
            const result = buildReservationWindow({
                startLocal: localValue(RESERVATION_LIMITS.MAX_LEAD_MS + HOUR),
                durationMinutes: 60,
                now: NOW,
            });

            expect(result).toEqual({ ok: false, reason: 'start-too-far' });
        });

        it('rejects a duration under the 15-minute minimum', () => {
            const result = buildReservationWindow({
                startLocal: localValue(HOUR),
                durationMinutes: 10,
                now: NOW,
            });

            expect(result).toEqual({ ok: false, reason: 'duration-too-short' });
        });

        it('rejects a duration over the four-hour maximum', () => {
            const result = buildReservationWindow({
                startLocal: localValue(HOUR),
                durationMinutes: 5 * 60,
                now: NOW,
            });

            expect(result).toEqual({ ok: false, reason: 'duration-too-long' });
        });

        it('rejects an empty or unparseable start', () => {
            expect(
                buildReservationWindow({ startLocal: '', durationMinutes: 60, now: NOW })
            ).toEqual({ ok: false, reason: 'start-invalid' });
            expect(
                buildReservationWindow({
                    startLocal: 'not-a-date',
                    durationMinutes: 60,
                    now: NOW,
                })
            ).toEqual({ ok: false, reason: 'start-invalid' });
        });
    });

    describe('nextTimeSlot', () => {
        it('rounds up to the next half hour', () => {
            expect(nextTimeSlot(new Date('2026-08-12T10:07:00'), 30).getMinutes()).toBe(30);
            expect(nextTimeSlot(new Date('2026-08-12T10:41:00'), 30).getMinutes()).toBe(0);
        });

        // "Now" is never a usable default: by the time the user has picked a
        // connector it is already behind the clock, and the server rejects it.
        it('always moves forward, even exactly on a boundary', () => {
            const onBoundary = new Date('2026-08-12T10:30:00');
            expect(nextTimeSlot(onBoundary, 30).getTime()).toBeGreaterThan(
                onBoundary.getTime()
            );
        });

        it('clears seconds so the value fits a minute-precision input', () => {
            const slot = nextTimeSlot(new Date('2026-08-12T10:07:43'), 30);
            expect(slot.getSeconds()).toBe(0);
            expect(slot.getMilliseconds()).toBe(0);
        });
    });

    describe('toDateTimeLocalValue', () => {
        // toISOString() would shift by the UTC offset — 7 hours in Jakarta — so a
        // 09:00 booking would render in the field as 02:00.
        it('formats local wall-clock time, not UTC', () => {
            const date = new Date(2026, 7, 12, 9, 5);
            expect(toDateTimeLocalValue(date)).toBe('2026-08-12T09:05');
        });

        it('zero-pads every component', () => {
            const date = new Date(2026, 0, 2, 3, 4);
            expect(toDateTimeLocalValue(date)).toBe('2026-01-02T03:04');
        });
    });
});
