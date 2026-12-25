import { describe, expect, it } from 'vitest';
import {
    applyMessage,
    deliveredKwh,
    NO_SESSION,
    sessionFromHistory,
    sessionFromTicket,
} from '../chargingSession';

const NOW = Date.parse('2026-12-25T10:00:00Z');

const ticket = (over: Record<string, unknown> = {}) => ({
    id: 't1',
    chargingStatus: 'IN_PROGRESS',
    progressPercent: 25,
    ticketKwh: 20,
    chargingSpeed: 'FAST',
    amountIdr: 60000,
    batteryPercentage: 45,
    estimatedCompletionAt: '2026-12-25T10:04:30Z',
    ...over,
});

describe('sessionFromTicket', () => {
    // After a reload the page offered "Start charging" for a session that was running.
    it('recognises a session that is already running', () => {
        expect(sessionFromTicket(ticket(), NOW)).toMatchObject({
            status: 'charging',
            progress: 25,
            batteryPercent: 45,
            remainingMinutes: 5,
            kwh: 20,
        });
    });

    it('treats a ticket that has not been started as idle', () => {
        const session = sessionFromTicket(
            ticket({ chargingStatus: 'NOT_STARTED', progressPercent: 0 }),
            NOW
        );
        expect(session.status).toBe('idle');
        expect(session.ticket?.id).toBe('t1');
    });

    it('is empty without a ticket', () => {
        expect(sessionFromTicket(null, NOW)).toEqual(NO_SESSION);
    });
});

describe('applyMessage', () => {
    const running = sessionFromTicket(ticket(), NOW);

    // The size was worked out from the battery on every message: 51.6 kWh became 51,
    // then 49.8, while the ticket stayed the same.
    it('keeps the size of the ticket while the battery fills up', () => {
        const next = applyMessage(
            running,
            { type: 'progress', ticket: ticket({ progressPercent: 50, batteryPercentage: 60 }) },
            NOW
        );
        expect(next).toMatchObject({ progress: 50, batteryPercent: 60, kwh: 20 });
        expect(deliveredKwh(next)).toBe(10);
    });

    it('ends with everything delivered when the session completes', () => {
        const next = applyMessage(
            running,
            { type: 'completed', ticket: null, completedTicket: ticket({ batteryPercentage: 80 }) },
            NOW
        );
        expect(next).toMatchObject({
            status: 'done',
            outcome: 'completed',
            ticket: null,
            batteryPercent: 80,
            remainingMinutes: null,
        });
        expect(deliveredKwh(next)).toBe(20);
    });

    it('ends with what was delivered so far when the session is stopped', () => {
        const next = applyMessage(
            running,
            { type: 'cancelled', ticket: null, cancelledTicket: ticket({ progressPercent: 40 }) },
            NOW
        );
        expect(next).toMatchObject({ status: 'done', outcome: 'cancelled', ticket: null });
        expect(deliveredKwh(next)).toBe(8);
    });

    // The answer to stopping and the message about it both arrive, in either order.
    it('keeps the next ticket when the end is reported twice', () => {
        const stopped = { type: 'cancelled', ticket: null, cancelledTicket: ticket() };
        const next = sessionFromTicket(ticket({ id: 't0', chargingStatus: 'NOT_STARTED' })).ticket;
        const ended = { ...applyMessage(running, stopped, NOW), ticket: next };
        expect(applyMessage(ended, stopped, NOW)).toEqual(ended);
    });

    it('ignores messages it does not know', () => {
        expect(applyMessage(running, { type: 'something-new' }, NOW)).toEqual(running);
    });
});

describe('sessionFromHistory', () => {
    const running = sessionFromTicket(ticket(), NOW);
    const entry = (over: Record<string, unknown> = {}) => ({
        station: 's1',
        endedAt: '2026-12-25T10:03:00Z',
        outcome: 'COMPLETED',
        progressPercent: 100,
        batteryPercentage: 80,
        ticketKwh: 20,
        ...over,
    });

    // The session finished while the connection was down, and the dialog went on
    // saying "in progress, battery 0%".
    it('takes the result of the last session at this station', () => {
        const history = [
            entry({ station: 's2', outcome: 'CANCELLED', endedAt: '2026-12-25T10:04:00Z' }),
            entry({ endedAt: '2026-12-24T10:03:00Z', outcome: 'CANCELLED' }),
            entry(),
        ];
        expect(sessionFromHistory(running, history, 's1')).toMatchObject({
            status: 'done',
            outcome: 'completed',
            progress: 100,
            batteryPercent: 80,
        });
    });

    it('admits it does not know how the session ended', () => {
        expect(sessionFromHistory(running, [], 's1')).toMatchObject({
            status: 'done',
            outcome: 'unknown',
            progress: 25,
        });
    });
});
