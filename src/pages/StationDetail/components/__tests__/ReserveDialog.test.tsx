import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchReservationAvailability = vi.fn();
vi.mock('../../../../api/reservations', () => ({
    fetchReservationAvailability: (...args: unknown[]) => fetchReservationAvailability(...args),
}));

import { makeCar, makeStation } from '../../__tests__/fixtures';
import { toDateTimeLocalValue } from '../../reservationWindow';
import ReserveDialog from '../ReserveDialog';

const setup = async (over: Partial<ComponentProps<typeof ReserveDialog>> = {}) => {
    const props = {
        open: true,
        station: makeStation(),
        cars: [makeCar()],
        carId: 'v1',
        onClose: vi.fn(),
        onConfirm: vi.fn().mockResolvedValue({ ok: true }),
        ...over,
    };
    render(<ReserveDialog {...props} />);
    await act(async () => {});
    return props;
};
const startField = () => screen.getByLabelText('Starts') as HTMLInputElement;
const reserveButton = () => screen.getByRole('button', { name: 'Reserve' });

describe('ReserveDialog', () => {
    beforeEach(() => {
        fetchReservationAvailability.mockReset().mockResolvedValue({
            ok: true,
            availability: { ports: 2, reserved: 1, available: 1 },
        });
    });

    // The user is agreeing to a plan, not a held port. Putting this under the
    // button — or omitting it — would be the product implying an assurance the
    // backend has no mechanism to keep.
    it('states up front that the port is not held', async () => {
        await setup();
        expect(screen.getByText(/not the port/i)).toBeInTheDocument();
    });

    it('defaults to a future start time, never now', async () => {
        await setup();
        // "Now" is never usable: by the time a connector is picked it is already
        // behind the clock, and the server rejects a start more than a minute past.
        expect(new Date(startField().value).getTime()).toBeGreaterThan(Date.now());
    });

    // It took the first car and the first connector, whichever they were: often a
    // combination that does not fit.
    it('starts from the active car and a connector it can use', async () => {
        await setup({
            cars: [
                makeCar(),
                makeCar({ id: 'v2', name: 'Kona', connectorTypes: ['Type2'] }),
            ],
            carId: 'v2',
        });
        expect(screen.getByRole('combobox', { name: /Car/ })).toHaveTextContent('Kona');
        expect(screen.getByText('Type2')).toBeInTheDocument();
        expect(screen.queryByText('CCS2')).not.toBeInTheDocument();
        expect(fetchReservationAvailability.mock.calls[0][0].connectorType).toBe('Type2');
    });

    it('offers a connector type once, however many of it there are', async () => {
        const [ccs, type2] = makeStation().connectors;
        await setup({
            cars: [],
            carId: null,
            station: { ...makeStation(), connectors: [ccs, { ...ccs, powerKW: 150 }, type2] },
        });
        expect(screen.getAllByRole('radio')).toHaveLength(2);
    });

    it('follows along when another car is chosen', async () => {
        const { onConfirm } = await setup({
            cars: [
                makeCar(),
                makeCar({ id: 'v2', name: 'Kona', connectorTypes: ['Type2'] }),
            ],
        });
        fireEvent.mouseDown(screen.getByRole('combobox', { name: /Car/ }));
        fireEvent.click(screen.getByRole('option', { name: 'Kona' }));
        await act(async () => {});
        fireEvent.click(reserveButton());
        expect(vi.mocked(onConfirm).mock.calls[0][0]).toMatchObject({
            connectorType: 'Type2',
            vehicleId: 'v2',
        });
        await act(async () => {});
    });

    it('lets a driver without a listed car pick any connector', async () => {
        const { onConfirm } = await setup({ cars: [], carId: null });
        fireEvent.click(screen.getByRole('radio', { name: 'Type2' }));
        await act(async () => {});
        fireEvent.click(reserveButton());
        expect(vi.mocked(onConfirm).mock.calls[0][0]).toMatchObject({
            connectorType: 'Type2',
            vehicleId: null,
        });
        await act(async () => {});
    });

    it('stays open until the slot is booked', async () => {
        const { onClose } = await setup({ onConfirm: vi.fn(() => new Promise<never>(() => {})) });
        fireEvent.click(reserveButton());
        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
        expect(onClose).not.toHaveBeenCalled();
    });

    it('shows durations in hours once there are any', async () => {
        await setup();
        fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Duration' }));
        expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
            '30 minutes',
            '1 hour',
            '2 hours',
            '4 hours',
        ]);
    });

    it('shows remaining capacity for the chosen window', async () => {
        await setup();
        expect(await screen.findByText(/1 of 2 slots free/i)).toBeInTheDocument();
    });

    it('blocks submission and says so when the window is full', async () => {
        fetchReservationAvailability.mockResolvedValue({
            ok: true,
            availability: { ports: 2, reserved: 2, available: 0 },
        });
        await setup();
        expect(await screen.findByText(/No slots free/i)).toBeInTheDocument();
        expect(reserveButton()).toBeDisabled();
    });

    // A degraded capacity read must not become an outage: the server re-checks on
    // create and is the authority.
    it('still allows booking when the capacity check itself fails', async () => {
        fetchReservationAvailability.mockResolvedValue({ ok: false, error: 'boom' });
        await setup();
        expect(reserveButton()).toBeEnabled();
        expect(screen.queryByText(/No slots free/i)).not.toBeInTheDocument();
    });

    it('refuses a past start time with a message that names the problem', async () => {
        await setup();
        fireEvent.change(startField(), {
            target: { value: toDateTimeLocalValue(new Date(Date.now() - 3600_000)) },
        });
        expect(screen.getByText('That start time has already passed.')).toBeInTheDocument();
        expect(reserveButton()).toBeDisabled();
    });

    it('refuses a start beyond the seven-day limit', async () => {
        await setup();
        fireEvent.change(startField(), {
            target: { value: toDateTimeLocalValue(new Date(Date.now() + 8 * 24 * 3600_000)) },
        });
        expect(screen.getByText('You can book up to 7 days ahead.')).toBeInTheDocument();
    });

    it('submits an ISO window, then closes', async () => {
        const { onConfirm, onClose } = await setup();
        fireEvent.click(reserveButton());
        const args = vi.mocked(onConfirm).mock.calls[0][0];
        expect(args.connectorType).toBe('CCS2');
        expect(args.vehicleId).toBe('v1');
        // ISO on the wire: the server parses with isISO8601().toDate(), and an
        // offset-less local string would be read as UTC.
        expect(args.startTime).toMatch(/Z$/);
        expect(new Date(args.endTime).getTime() - new Date(args.startTime).getTime()).toBe(
            3600_000
        );
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    it('stays open and says why when the booking is refused', async () => {
        const { onClose } = await setup({
            onConfirm: vi.fn().mockResolvedValue({ ok: false, error: 'No capacity left.' }),
        });
        fireEvent.click(reserveButton());
        expect(await screen.findByText('No capacity left.')).toBeInTheDocument();
        expect(onClose).not.toHaveBeenCalled();
    });

    it('is named for assistive tech', async () => {
        await setup();
        expect(screen.getByRole('dialog', { name: 'Reserve a slot' })).toBeInTheDocument();
    });
});
