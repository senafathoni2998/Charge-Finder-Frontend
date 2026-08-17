import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const mockFetchReservationAvailability = vi.fn();
vi.mock('../../../../api/reservations', () => ({
    fetchReservationAvailability: (...args: any[]) =>
        mockFetchReservationAvailability(...args),
}));

import ReserveDialog from '../ReserveDialog';
import { toDateTimeLocalValue } from '../../reservationWindow';

const vehicles: any = [{ id: 'v1', name: 'Ioniq 5' }];

const renderDialog = (overrides: Record<string, any> = {}) =>
    render(
        <ReserveDialog
            open
            stationId="st1"
            connectorTypes={['CCS2', 'Type2']}
            vehicles={vehicles}
            onClose={vi.fn()}
            onConfirm={vi.fn()}
            {...overrides}
        />
    );

const startField = () => screen.getByLabelText('Starts') as HTMLInputElement;

describe('ReserveDialog', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockFetchReservationAvailability.mockResolvedValue({
            ok: true,
            availability: {
                stationId: 'st1',
                connectorType: 'CCS2',
                startTime: '',
                endTime: '',
                ports: 2,
                reserved: 1,
                available: 1,
            },
        });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    // The user is agreeing to a plan, not a held port. Putting this under the
    // button — or omitting it — would be the product implying an assurance the
    // backend has no mechanism to keep.
    it('states up front that the port is not held', () => {
        renderDialog();
        expect(screen.getByText(/not the port/i)).toBeInTheDocument();
    });

    it('defaults to a future start time, never now', () => {
        renderDialog();
        // "Now" is never usable: by the time a connector is picked it is already
        // behind the clock, and the server rejects a start more than a minute past.
        expect(new Date(startField().value).getTime()).toBeGreaterThan(Date.now());
    });

    it('shows remaining capacity for the chosen window', async () => {
        renderDialog();
        await waitFor(() =>
            expect(screen.getByText(/1 of 2 slots free/i)).toBeInTheDocument()
        );
    });

    it('blocks submission and says so when the window is full', async () => {
        mockFetchReservationAvailability.mockResolvedValue({
            ok: true,
            availability: { ports: 2, reserved: 2, available: 0 },
        });
        renderDialog();

        await waitFor(() =>
            expect(screen.getByText(/No slots free/i)).toBeInTheDocument()
        );
        expect(screen.getByRole('button', { name: 'Reserve' })).toBeDisabled();
    });

    // A degraded capacity read must not become an outage: the server re-checks on
    // create and is the authority.
    it('still allows booking when the capacity check itself fails', async () => {
        mockFetchReservationAvailability.mockResolvedValue({ ok: false, error: 'boom' });
        renderDialog();

        await waitFor(() =>
            expect(screen.getByRole('button', { name: 'Reserve' })).toBeEnabled()
        );
        expect(screen.queryByText(/No slots free/i)).not.toBeInTheDocument();
    });

    it('refuses a past start time with a message that names the problem', () => {
        renderDialog();

        fireEvent.change(startField(), {
            target: { value: toDateTimeLocalValue(new Date(Date.now() - 3600_000)) },
        });

        expect(screen.getByText('That start time has already passed.')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Reserve' })).toBeDisabled();
    });

    it('refuses a start beyond the seven-day limit', () => {
        renderDialog();

        fireEvent.change(startField(), {
            target: {
                value: toDateTimeLocalValue(new Date(Date.now() + 8 * 24 * 3600_000)),
            },
        });

        expect(screen.getByText('You can book up to 7 days ahead.')).toBeInTheDocument();
    });

    it('submits an ISO window and the chosen connector', async () => {
        const onConfirm = vi.fn();
        renderDialog({ onConfirm });

        await waitFor(() =>
            expect(screen.getByRole('button', { name: 'Reserve' })).toBeEnabled()
        );
        fireEvent.click(screen.getByRole('button', { name: 'Reserve' }));

        expect(onConfirm).toHaveBeenCalledTimes(1);
        const args = onConfirm.mock.calls[0][0];
        expect(args.connectorType).toBe('CCS2');
        // ISO on the wire: the server parses with isISO8601().toDate(), and an
        // offset-less local string would be read as UTC.
        expect(args.startTime).toMatch(/Z$/);
        expect(
            new Date(args.endTime).getTime() - new Date(args.startTime).getTime()
        ).toBe(3600_000);
        expect(args.vehicleId).toBe('v1');
    });

    it('surfaces a submit error rather than closing silently', () => {
        renderDialog({ submitError: 'No capacity for that window.' });
        expect(screen.getByText('No capacity for that window.')).toBeInTheDocument();
    });

    it('disables the action while submitting', () => {
        renderDialog({ isSubmitting: true });
        expect(screen.getByRole('button', { name: 'Reserving…' })).toBeDisabled();
    });

    it('labels the dialog for assistive tech', () => {
        renderDialog();
        expect(screen.getByRole('dialog')).toHaveAttribute(
            'aria-labelledby',
            'reserve-dialog-title'
        );
    });
});
