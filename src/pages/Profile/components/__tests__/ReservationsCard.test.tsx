import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Reservation } from '../../../../api/reservations';

const fetchMyReservations = vi.fn();
const cancelReservation = vi.fn();
vi.mock('../../../../api/reservations', () => ({
    fetchMyReservations: (...args: unknown[]) => fetchMyReservations(...args),
    cancelReservation: (...args: unknown[]) => cancelReservation(...args),
}));

import ReservationsCard from '../ReservationsCard';

const build = (over: Partial<Reservation> = {}): Reservation => ({
    id: 'r1',
    station: { id: 'st1', name: 'Senayan Hub', address: 'Jl. Asia Afrika' },
    connectorType: 'CCS2',
    startTime: new Date(2027, 0, 12, 9).toISOString(),
    endTime: new Date(2027, 0, 12, 10).toISOString(),
    status: 'ACTIVE',
    effectiveStatus: 'ACTIVE',
    isPast: false,
    vehicle: { id: 'v1', name: 'Ioniq 5' },
    notes: null,
    createdAt: null,
    updatedAt: null,
    ...over,
});
const later = build({
    id: 'r2',
    station: { id: 'st2', name: 'Kemang Point' },
    startTime: new Date(2027, 1, 3, 9).toISOString(),
    endTime: null,
});
const passed = build({
    id: 'r3',
    station: { id: 'st3', name: 'Blok M' },
    effectiveStatus: 'EXPIRED',
    isPast: true,
});
const cancelled = build({
    id: 'r4',
    station: { id: 'st4', name: 'Tebet Eco' },
    status: 'CANCELLED',
    effectiveStatus: 'CANCELLED',
});

const show = async (reservations: Reservation[]) => {
    fetchMyReservations.mockResolvedValue({ ok: true, reservations });
    render(
        <MemoryRouter>
            <ReservationsCard />
        </MemoryRouter>
    );
    await act(async () => {});
};

describe('ReservationsCard', () => {
    beforeEach(() => vi.clearAllMocks());

    // The server sends the furthest one first, which put the next one last.
    it('lists what is coming up, soonest first', async () => {
        await show([later, build()]);
        const rows = screen.getAllByRole('listitem');
        expect(rows).toHaveLength(2);
        expect(within(rows[0]).getByText('Senayan Hub')).toBeInTheDocument();
        expect(within(rows[0]).getByText(/^Tue, Jan 12, 09:00.AM–10:00.AM$/)).toBeInTheDocument();
        expect(within(rows[0]).getByText('CCS2, Ioniq 5')).toBeInTheDocument();
        expect(within(rows[1]).getByText('Kemang Point')).toBeInTheDocument();
    });

    it('links to the station', async () => {
        await show([build()]);
        expect(screen.getByRole('link', { name: 'Senayan Hub' })).toHaveAttribute(
            'href',
            '/station/st1'
        );
    });

    // The backend counts reservations against the connector's total ports and never
    // touches the free ones, so it cannot promise a held slot. The person who would
    // find out is standing at a full charger.
    it('says plainly that a reservation does not hold the port', async () => {
        await show([build()]);
        expect(screen.getByText(/does not hold a port/i)).toBeInTheDocument();
        // Somebody would drive there.
        expect(screen.getByText(/sample stations, which do not exist/)).toBeInTheDocument();
    });

    // Somebody would have driven to a station that closed after they booked.
    it('says so when the station has gone offline since', async () => {
        const offline = { id: 'st1', name: 'Senayan Hub', status: 'OFFLINE' as const };
        await show([build({ station: offline }), later, { ...passed, station: offline }]);
        fireEvent.click(screen.getByRole('button', { name: 'Show 1 earlier' }));
        const [closed, open, over] = screen.getAllByRole('listitem');
        expect(
            within(closed).getByText(
                'This station is offline right now. Check again later, or cancel the reservation.'
            )
        ).toBeInTheDocument();
        expect(within(open).queryByText(/offline/)).not.toBeInTheDocument();
        expect(within(over).queryByText(/offline/)).not.toBeInTheDocument();
    });

    // Cancelled or not, somebody may still be counting on it.
    it('keeps one in sight when its station was removed, until its time is over', async () => {
        const gone = (one: Reservation, name?: string) => ({ ...one, station: name ? { id: null, name } : null });
        await show([gone(cancelled, 'Tebet Eco'), gone(later), gone(passed, 'Blok M')]);
        const [told, untold] = screen.getAllByRole('listitem');
        for (const row of [told, untold]) {
            expect(
                within(row).getByText('This station was removed from the app, so this reservation no longer counts.')
            ).toBeInTheDocument();
        }
        expect(within(told).getByText('Tebet Eco')).toBeInTheDocument();
        expect(within(told).getByText('Cancelled')).toBeInTheDocument();
        expect(within(told).queryByRole('button')).not.toBeInTheDocument();
        // Removed before that cancelled anything, so it still takes up the hour.
        expect(within(untold).getByRole('button', { name: 'Cancel reservation' })).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Show 1 earlier' }));
        const [, , over] = screen.getAllByRole('listitem');
        expect(over).toHaveTextContent('Blok M');
        expect(within(over).queryByText(/removed/)).not.toBeInTheDocument();
    });

    it('keeps past ones out of the way until asked', async () => {
        await show([build(), passed, cancelled]);
        expect(screen.queryByText('Blok M')).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Show 2 earlier' }));
        expect(screen.getByText('Passed')).toBeInTheDocument();
        expect(screen.getByText('Cancelled')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Hide earlier' }));
        expect(screen.queryByText('Blok M')).not.toBeInTheDocument();
    });

    it('asks before it cancels, then shows what the server has', async () => {
        cancelReservation.mockResolvedValue({ ok: true, reservation: { id: 'r1' } });
        await show([build()]);
        fireEvent.click(screen.getByRole('button', { name: 'Cancel reservation' }));
        expect(cancelReservation).not.toHaveBeenCalled();

        fetchMyReservations.mockResolvedValue({
            ok: true,
            reservations: [build({ effectiveStatus: 'CANCELLED', status: 'CANCELLED' })],
        });
        const dialog = await screen.findByRole('dialog', { name: 'Cancel this reservation?' });
        expect(within(dialog).getByText('Senayan Hub')).toBeInTheDocument();
        expect(within(dialog).getByText(/^Tue, Jan 12/)).toBeInTheDocument();
        fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel reservation' }));
        await waitFor(() => expect(cancelReservation).toHaveBeenCalledWith('r1'));

        // The reply to a cancellation has no station in it: the row lost its name.
        fireEvent.click(await screen.findByRole('button', { name: 'Show 1 earlier' }));
        expect(screen.getByText('Senayan Hub')).toBeInTheDocument();
        expect(screen.getByText('Cancelled')).toBeInTheDocument();
    });

    // One failed cancellation used to replace the whole list with an error.
    it('keeps the list when cancelling fails, and says why', async () => {
        cancelReservation.mockResolvedValue({ ok: false, error: 'No connection.' });
        await show([build()]);
        fireEvent.click(screen.getByRole('button', { name: 'Cancel reservation' }));
        const dialog = await screen.findByRole('dialog');
        fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel reservation' }));
        expect(await within(dialog).findByText('No connection.')).toBeInTheDocument();
        // In the question, and still in the list behind it.
        expect(screen.getAllByText('Senayan Hub')).toHaveLength(2);
    });

    it('does not say there are none while it is still loading', () => {
        fetchMyReservations.mockReturnValue(new Promise(() => {}));
        render(
            <MemoryRouter>
                <ReservationsCard />
            </MemoryRouter>
        );
        expect(screen.queryByText(/No reservations yet/)).not.toBeInTheDocument();
    });

    it('offers to try again when they could not be loaded', async () => {
        fetchMyReservations.mockResolvedValueOnce({ ok: false, reservations: [], error: 'boom' });
        render(
            <MemoryRouter>
                <ReservationsCard />
            </MemoryRouter>
        );
        expect(await screen.findByText('boom')).toBeInTheDocument();
        fetchMyReservations.mockResolvedValue({ ok: true, reservations: [build()] });
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
        expect(await screen.findByText('Senayan Hub')).toBeInTheDocument();
        expect(screen.queryByText('boom')).not.toBeInTheDocument();
    });

    it('explains where reservations come from when there are none', async () => {
        await show([]);
        expect(screen.getByText(/No reservations yet/)).toBeInTheDocument();
        // The usual map has none that can be reserved.
        expect(screen.getByRole('link', { name: 'Open the sample stations' })).toHaveAttribute(
            'href',
            '/?samples=1'
        );
    });
});
