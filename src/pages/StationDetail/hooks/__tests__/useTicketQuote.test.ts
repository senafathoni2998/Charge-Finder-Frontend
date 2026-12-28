import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

const mockFetchTicketQuote = vi.fn();
vi.mock('../../../../api/tickets', () => ({
    fetchTicketQuote: (...args: any[]) => mockFetchTicketQuote(...args),
}));

import { useTicketQuote } from '../useTicketQuote';

const quote = (amountIdr: number) => ({
    ok: true,
    quote: {
        amountIdr,
        currency: 'IDR',
        exponent: 0,
        pricePerKwhIdr: 2500,
        ticketKwh: 20,
        chargingSpeed: 'NORMAL',
        tier: 'base',
    },
});

describe('useTicketQuote', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.useFakeTimers();
        mockFetchTicketQuote.mockResolvedValue(quote(50000));
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('does not fetch until the input settles', async () => {
        const { rerender } = renderHook(
            ({ kwh }) => useTicketQuote({ stationId: 's1', ticketKwh: kwh }),
            { initialProps: { kwh: 1 } }
        );

        // The kWh field is free text; a quote per keystroke is a request per
        // keystroke.
        rerender({ kwh: 12 });
        rerender({ kwh: 123 });
        expect(mockFetchTicketQuote).not.toHaveBeenCalled();

        await act(async () => {
            vi.advanceTimersByTime(400);
        });

        expect(mockFetchTicketQuote).toHaveBeenCalledTimes(1);
        expect(mockFetchTicketQuote.mock.calls[0][0]).toMatchObject({
            stationId: 's1',
            ticketKwh: 123,
        });
    });

    it('exposes the server amount rather than computing one', async () => {
        const { result } = renderHook(() =>
            useTicketQuote({ stationId: 's1', ticketKwh: 20 })
        );

        await act(async () => {
            vi.advanceTimersByTime(400);
        });

        expect(result.current.quote?.amountIdr).toBe(50000);
    });

    it('skips fetching for a non-positive or unusable size', async () => {
        renderHook(() => useTicketQuote({ stationId: 's1', ticketKwh: 0 }));
        renderHook(() => useTicketQuote({ stationId: 's1', ticketKwh: NaN }));
        renderHook(() => useTicketQuote({ stationId: null, ticketKwh: 20 }));

        await act(async () => {
            vi.advanceTimersByTime(400);
        });

        expect(mockFetchTicketQuote).not.toHaveBeenCalled();
    });

    // A stale response overwriting a newer one would show the user a price for a
    // size they are no longer asking about. Aborting alone does not prevent it:
    // a request can resolve just before its signal fires.
    it('ignores a response that arrives after a newer request was made', async () => {
        let resolveFirst!: (v: unknown) => void;
        mockFetchTicketQuote.mockReturnValueOnce(
            new Promise((resolve) => {
                resolveFirst = resolve;
            })
        );
        mockFetchTicketQuote.mockResolvedValueOnce(quote(99999));

        const { result, rerender } = renderHook(
            ({ kwh }) => useTicketQuote({ stationId: 's1', ticketKwh: kwh }),
            { initialProps: { kwh: 10 } }
        );

        await act(async () => {
            vi.advanceTimersByTime(400);
        });

        rerender({ kwh: 20 });
        await act(async () => {
            vi.advanceTimersByTime(400);
        });

        await act(async () => {
            resolveFirst(quote(11111));
        });

        expect(result.current.quote?.amountIdr).not.toBe(11111);
    });

    // For one frame the old price stood next to the new amount, with the buy button on.
    it('never pairs an amount with the price of another one', async () => {
        const seen: [number, number | undefined, boolean][] = [];
        const { result, rerender } = renderHook(
            ({ kwh }) => {
                const state = useTicketQuote({ stationId: 's1', ticketKwh: kwh });
                seen.push([kwh, state.quote?.amountIdr, state.loading]);
                return state;
            },
            { initialProps: { kwh: 20 } }
        );
        await act(async () => {
            vi.advanceTimersByTime(400);
        });
        expect(result.current).toMatchObject({ quote: { amountIdr: 50000 }, loading: false });

        mockFetchTicketQuote.mockResolvedValue({ ok: false, error: 'boom' });
        rerender({ kwh: 21 });
        await act(async () => {
            vi.advanceTimersByTime(400);
        });
        expect(result.current).toMatchObject({ quote: null, loading: false, error: 'boom' });
        const other = seen.filter(([kwh]) => kwh === 21);
        expect(other.every(([, amount]) => amount === undefined)).toBe(true);
        expect(other[0][2]).toBe(true);
    });

    it('can try again after a failure', async () => {
        mockFetchTicketQuote.mockResolvedValueOnce({ ok: false, error: 'boom' });
        const { result } = renderHook(() =>
            useTicketQuote({ stationId: 's1', ticketKwh: 20 })
        );
        await act(async () => {
            vi.advanceTimersByTime(400);
        });
        expect(result.current.error).toBe('boom');

        await act(async () => {
            result.current.retry();
        });
        await act(async () => {
            vi.advanceTimersByTime(400);
        });
        expect(result.current.error).toBeNull();
        expect(result.current.quote?.amountIdr).toBe(50000);
    });
});
