import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
    fetchActiveTicketForStation: vi.fn(),
    requestChargingTicket: vi.fn(),
    cancelTicketRequest: vi.fn(),
    startChargingSession: vi.fn(),
    cancelChargingSession: vi.fn(),
    completeChargingSession: vi.fn(),
    fetchChargingHistory: vi.fn(),
}));
vi.mock('../../../../api/tickets', () => ({
    fetchActiveTicketForStation: api.fetchActiveTicketForStation,
    requestChargingTicket: api.requestChargingTicket,
    cancelTicketRequest: api.cancelTicketRequest,
}));
vi.mock('../../../../api/charging', () => ({
    startChargingSession: api.startChargingSession,
    cancelChargingSession: api.cancelChargingSession,
    completeChargingSession: api.completeChargingSession,
}));
vi.mock('../../../../api/chargingHistory', () => ({
    fetchChargingHistory: api.fetchChargingHistory,
}));

const checkSession = vi.hoisted(() => vi.fn());
vi.mock('../../../../utils/session', () => ({ checkSession }));

import { useChargingSession } from '../useChargingSession';

class FakeSocket {
    static all: FakeSocket[] = [];
    onopen: (() => void) | null = null;
    onmessage: ((event: MessageEvent) => void) | null = null;
    onerror: (() => void) | null = null;
    onclose: ((event: { code: number }) => void) | null = null;
    close = vi.fn();
    constructor(public url: string) {
        FakeSocket.all.push(this);
    }
}
const socket = () => FakeSocket.all[FakeSocket.all.length - 1];
const say = async (payload: Record<string, unknown>) =>
    act(async () => {
        socket().onmessage?.({ data: JSON.stringify(payload) } as MessageEvent);
        await vi.advanceTimersByTimeAsync(0);
    });

const ticket = (over: Record<string, unknown> = {}) => ({
    id: 't1',
    chargingStatus: 'IN_PROGRESS',
    progressPercent: 30,
    batteryPercentage: 50,
    ticketKwh: 20,
    ...over,
});

const events = { onStarted: vi.fn(), onTarget: vi.fn(), onEnded: vi.fn(), onUnpaid: vi.fn() };
const setup = async (signedIn = true) => {
    const view = renderHook(() =>
        useChargingSession({ stationId: 's1', signedIn, ...events })
    );
    await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
    });
    return view;
};

describe('useChargingSession', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.clearAllMocks();
        FakeSocket.all = [];
        vi.stubGlobal('WebSocket', FakeSocket);
        api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: null });
        api.fetchChargingHistory.mockResolvedValue({ ok: true, history: [] });
        api.completeChargingSession.mockResolvedValue({ ok: true, ticket: null });
    });
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    describe('a ticket that has to be paid', () => {
        const unpaid = ticket({
            chargingStatus: 'NOT_STARTED',
            payment: { status: 'PENDING', url: 'https://pay.test/1', expiresAt: null },
        });
        const isPaid = ticket({ chargingStatus: 'NOT_STARTED', payment: { status: 'PAID' } });

        it('says where to pay it', async () => {
            const { result } = await setup();
            api.requestChargingTicket.mockResolvedValue({ ok: true, ticket: unpaid });
            const order = { chargingSpeed: 'NORMAL', ticketKwh: 20, expectedAmountIdr: 1 } as const;
            let answer;
            await act(async () => {
                answer = await result.current.buy(order);
            });
            expect(answer).toEqual({ ok: true, payAt: 'https://pay.test/1' });
        });

        // The server made the ticket, and the answer came too late.
        it('looks for the ticket after all when buying one failed', async () => {
            const { result } = await setup();
            api.requestChargingTicket.mockResolvedValue({ ok: false, error: 'It took too long.' });
            api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: unpaid });
            const order = { chargingSpeed: 'NORMAL', ticketKwh: 20, expectedAmountIdr: 1 } as const;
            await act(async () => {
                expect(await result.current.buy(order)).toEqual({ ok: false, error: 'It took too long.' });
            });
            expect(result.current.session.ticket?.payment?.isPaid).toBe(false);
        });

        // It can be paid on a phone, with this page still open on a computer.
        it('looks every few seconds whether that has happened', async () => {
            api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: unpaid });
            const { result } = await setup();
            expect(result.current.session.ticket?.payment?.isPaid).toBe(false);
            api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: isPaid });
            await act(() => vi.advanceTimersByTimeAsync(5000));
            expect(result.current.session.ticket?.payment?.isPaid).toBe(true);

            const asked = api.fetchActiveTicketForStation.mock.calls.length;
            await act(() => vi.advanceTimersByTimeAsync(30_000));
            expect(api.fetchActiveTicketForStation).toHaveBeenCalledTimes(asked);
        });

        it('does not look while nobody is looking', async () => {
            api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: unpaid });
            await setup();
            const asked = api.fetchActiveTicketForStation.mock.calls.length;
            const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
            await act(() => vi.advanceTimersByTimeAsync(30_000));
            expect(api.fetchActiveTicketForStation).toHaveBeenCalledTimes(asked);
            hidden.mockRestore();
        });

        it('is gone once it is cancelled', async () => {
            api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: isPaid });
            const { result } = await setup();
            api.cancelTicketRequest.mockResolvedValue({ ok: true, refund: 'DONE' });
            api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: null });
            let answer;
            await act(async () => {
                answer = await result.current.cancelTicket();
            });
            expect(answer).toEqual({ ok: true, refund: 'DONE' });
            expect(result.current.session.ticket).toBeNull();
        });

        it('stays when cancelling did not work', async () => {
            api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: isPaid });
            const { result } = await setup();
            api.cancelTicketRequest.mockResolvedValue({ ok: false, error: 'No connection.' });
            await act(async () => {
                expect(await result.current.cancelTicket()).toEqual({ ok: false, error: 'No connection.' });
            });
            expect(result.current.session.ticket).not.toBeNull();
        });
    });

    // Every visitor's browser kept knocking on a door that needs signing in.
    it('leaves the server alone for a visitor who is not signed in', async () => {
        const { result } = await setup(false);
        expect(FakeSocket.all).toHaveLength(0);
        expect(api.fetchActiveTicketForStation).not.toHaveBeenCalled();
        expect(result.current.checking).toBe(false);
    });

    it('picks up a session that is already running when the page opens', async () => {
        api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: ticket() });
        const { result } = await setup();
        expect(result.current.checking).toBe(false);
        expect(result.current.session).toMatchObject({ status: 'charging', progress: 30 });
    });

    it('stops waiting for a server that does not answer', async () => {
        api.fetchActiveTicketForStation.mockReturnValue(new Promise(() => {}));
        const { result } = await setup();
        expect(result.current.checking).toBe(true);
        await act(() => vi.advanceTimersByTimeAsync(5000));
        expect(result.current.checking).toBe(false);
    });

    it('follows the session as the server reports it', async () => {
        const { result } = await setup();
        await say({ type: 'started', ticket: ticket({ progressPercent: 0 }) });
        expect(events.onStarted).toHaveBeenCalledTimes(1);

        await say({ type: 'progress', ticket: ticket({ progressPercent: 60 }) });
        expect(result.current.session.progress).toBe(60);

        await say({ type: 'target-reached', notifyAtPercent: 80 });
        expect(events.onTarget).toHaveBeenCalledWith(80);

        await say({ type: 'completed', ticket: null, completedTicket: ticket() });
        expect(result.current.session).toMatchObject({ status: 'done', outcome: 'completed' });
        expect(events.onEnded).toHaveBeenCalledWith('completed');
    });

    it('ignores a message it cannot read', async () => {
        const { result } = await setup();
        act(() => socket().onmessage?.({ data: 'not-json{' } as MessageEvent));
        expect(result.current.session.status).toBe('idle');
    });

    it('asks the server to finish a session that reports 100%', async () => {
        await setup();
        await say({ type: 'progress', ticket: ticket({ progressPercent: 100 }) });
        expect(api.completeChargingSession).toHaveBeenCalledWith({ stationId: 's1' });
    });

    it('finds out how a session ended while the connection was down', async () => {
        api.fetchActiveTicketForStation.mockResolvedValueOnce({ ok: true, ticket: ticket() });
        api.fetchChargingHistory.mockResolvedValue({
            ok: true,
            history: [{ ticketId: 't1', endedAt: '2026-12-25T10:00:00Z', outcome: 'COMPLETED', batteryPercentage: 90 }],
        });
        const { result } = await setup();
        await say({ type: 'initial', ticket: null });
        expect(result.current.session).toMatchObject({
            status: 'done',
            outcome: 'completed',
            batteryPercent: 90,
        });
        expect(events.onEnded).toHaveBeenCalledWith('completed');
    });

    // The server keeps an older ticket when another one is bought, and goes back to it
    // once the newer one is used up. The page took that for "not charging yet": nobody
    // heard how the session ended, and the car seemed to be charging somewhere else.
    describe('with an older ticket left', () => {
        const older = ticket({ id: 't0', chargingStatus: 'NOT_STARTED', progressPercent: 0, ticketKwh: 10 });

        it('sees that charging ended while the connection was down', async () => {
            api.fetchActiveTicketForStation.mockResolvedValueOnce({ ok: true, ticket: ticket() });
            api.fetchChargingHistory.mockResolvedValue({
                ok: true,
                history: [{ ticketId: 't1', endedAt: '2026-12-25T10:00:00Z', outcome: 'COMPLETED' }],
            });
            const { result } = await setup();
            await say({ type: 'initial', ticket: older });
            expect(result.current.session).toMatchObject({
                status: 'done',
                outcome: 'completed',
                kwh: 20,
                ticket: { id: 't0', kwh: 10 },
            });
            expect(events.onEnded).toHaveBeenCalledWith('completed');
        });

        it('offers it after charging, next to the result', async () => {
            api.fetchActiveTicketForStation.mockResolvedValueOnce({ ok: true, ticket: ticket() });
            const { result } = await setup();
            api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: older });
            await say({ type: 'completed', ticket: null, completedTicket: ticket() });
            expect(result.current.session).toMatchObject({
                status: 'done',
                outcome: 'completed',
                kwh: 20,
                ticket: { id: 't0' },
            });
            // Neither does a connection that comes back make the result go away.
            await say({ type: 'initial', ticket: older });
            expect(result.current.session).toMatchObject({ status: 'done', ticket: { id: 't0' } });
            expect(events.onEnded).toHaveBeenCalledTimes(1);
        });

        it('offers it after stopping', async () => {
            api.fetchActiveTicketForStation.mockResolvedValueOnce({ ok: true, ticket: ticket() });
            api.cancelChargingSession.mockResolvedValue({ ok: true, ticket: ticket() });
            const { result } = await setup();
            api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: older });
            await act(async () => {
                await result.current.stop();
                await vi.advanceTimersByTimeAsync(0);
            });
            expect(result.current.session).toMatchObject({
                status: 'done',
                outcome: 'cancelled',
                ticket: { id: 't0' },
            });
        });
    });

    it('keeps a ticket that was bought before the first answer came in', async () => {
        let answer: (value: unknown) => void = () => {};
        api.fetchActiveTicketForStation.mockReturnValueOnce(
            new Promise((resolve) => {
                answer = resolve;
            })
        );
        api.requestChargingTicket.mockResolvedValue({
            ok: true,
            ticket: ticket({ chargingStatus: 'NOT_STARTED', progressPercent: 0 }),
        });
        const { result } = await setup();
        await act(async () => {
            await result.current.buy({ chargingSpeed: 'NORMAL', ticketKwh: 20, expectedAmountIdr: 50_000 });
        });
        await act(async () => {
            answer({ ok: true, ticket: null });
            await vi.advanceTimersByTimeAsync(0);
        });
        expect(result.current.session.ticket?.id).toBe('t1');
    });

    // On networks that block WebSockets the page stayed at its first reading forever.
    it('keeps the figures moving over plain requests while the socket is down', async () => {
        api.fetchActiveTicketForStation.mockResolvedValueOnce({ ok: true, ticket: ticket() });
        const { result } = await setup();
        api.fetchActiveTicketForStation.mockResolvedValue({
            ok: true,
            ticket: ticket({ progressPercent: 70 }),
        });
        await act(async () => {
            socket().onclose?.({ code: 1006 });
            await vi.advanceTimersByTimeAsync(0);
        });
        expect(result.current.session.progress).toBe(70);
        expect(result.current.stale).toBe(false);
    });

    it('says the figures are old when requests fail as well', async () => {
        api.fetchActiveTicketForStation.mockResolvedValueOnce({ ok: true, ticket: ticket() });
        const { result } = await setup();
        api.fetchActiveTicketForStation.mockResolvedValue({ ok: false });
        await act(async () => {
            socket().onclose?.({ code: 1006 });
            await vi.advanceTimersByTimeAsync(0);
        });
        expect(result.current.stale).toBe(true);
        expect(result.current.session.progress).toBe(30);

        await act(() => vi.advanceTimersByTimeAsync(30_000));
        expect(FakeSocket.all.length).toBeGreaterThan(1);
        act(() => socket().onopen?.());
        expect(result.current.stale).toBe(false);
    });

    // The page went on as if somebody was signed in, and knocked for ever.
    it.each([
        ['ends the session', 1008, true],
        ['does not let them in', 1006, false],
    ])('finds out whether somebody is still signed in when the server %s', async (_what, code, opened) => {
        await setup();
        act(() => {
            if (opened) socket().onopen?.();
            socket().onclose?.({ code });
        });
        expect(checkSession).toHaveBeenCalledTimes(1);
    });

    it('takes a lost connection for just that', async () => {
        await setup();
        act(() => {
            socket().onopen?.();
            socket().onclose?.({ code: 1006 });
        });
        expect(checkSession).not.toHaveBeenCalled();
    });

    it('stops reconnecting once the page is gone', async () => {
        const { unmount } = await setup();
        act(() => socket().onclose?.({ code: 1006 }));
        unmount();
        const count = FakeSocket.all.length;
        await vi.advanceTimersByTimeAsync(120_000);
        expect(FakeSocket.all).toHaveLength(count);
    });

    // The server had stopped it, only its answer got lost. Asked once more, it said that
    // there was nothing to stop, and that is what the driver got to see.
    it('knows that it has stopped, even if the answer got lost', async () => {
        api.fetchActiveTicketForStation.mockResolvedValueOnce({ ok: true, ticket: ticket() });
        api.cancelChargingSession.mockResolvedValue({ ok: false, error: 'Took too long' });
        api.completeChargingSession.mockResolvedValue({ ok: false, error: 'No active session' });
        const { result } = await setup();
        api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: null });
        api.fetchChargingHistory.mockResolvedValue({
            ok: true,
            history: [{ ticketId: 't1', outcome: 'CANCELLED', endedAt: '2026-12-27T10:00:00Z' }],
        });
        let outcome: { ok: boolean; error?: string } | undefined;
        await act(async () => {
            outcome = await result.current.stop();
        });
        expect(outcome).toEqual({ ok: true });
        expect(result.current.session).toMatchObject({ status: 'done', outcome: 'cancelled' });
    });

    it('keeps the session running when stopping it fails, and says why', async () => {
        api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: ticket() });
        api.cancelChargingSession.mockResolvedValue({ ok: false, error: 'Server busy' });
        const { result } = await setup();
        let outcome: { ok: boolean; error?: string } | undefined;
        await act(async () => {
            outcome = await result.current.stop();
        });
        expect(outcome).toEqual({ ok: false, error: 'Server busy' });
        expect(result.current.session.status).toBe('charging');
    });

    it('shows what was delivered after stopping', async () => {
        api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: ticket() });
        api.cancelChargingSession.mockResolvedValue({
            ok: true,
            ticket: ticket({ progressPercent: 45 }),
        });
        const { result } = await setup();
        await act(async () => {
            await result.current.stop();
        });
        expect(result.current.session).toMatchObject({
            status: 'done',
            outcome: 'cancelled',
            progress: 45,
        });
    });

    it('holds the ticket it bought and starts it', async () => {
        api.requestChargingTicket.mockResolvedValue({
            ok: true,
            ticket: ticket({ chargingStatus: 'NOT_STARTED', progressPercent: 0 }),
        });
        api.startChargingSession.mockResolvedValue({ ok: true, ticket: ticket({ progressPercent: 0 }) });
        const { result } = await setup();
        await act(async () => {
            await result.current.buy({ chargingSpeed: 'NORMAL', ticketKwh: 20, expectedAmountIdr: 50_000 });
        });
        expect(result.current.session).toMatchObject({ status: 'idle', kwh: 20 });
        expect(result.current.session.ticket?.id).toBe('t1');

        await act(async () => {
            await result.current.start({
                connectorType: 'CCS2',
                vehicleId: 'v1',
                batteryPercent: 35,
                notifyAtPercent: 80,
            });
        });
        expect(api.startChargingSession).toHaveBeenCalledWith({
            stationId: 's1',
            connectorType: 'CCS2',
            vehicleId: 'v1',
            batteryPercent: 35,
            notifyAtPercent: 80,
        });
        expect(result.current.session.status).toBe('charging');
    });
});
