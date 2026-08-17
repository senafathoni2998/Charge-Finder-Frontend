import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ReservationsCard from '../ReservationsCard';
import type { Reservation } from '../../../../api/reservations';

const build = (over: Partial<Reservation> = {}): Reservation => ({
    id: 'r1',
    station: { id: 'st1', name: 'Senayan Hub', address: 'Jl. Asia Afrika' },
    connectorType: 'CCS2',
    startTime: '2026-08-12T02:00:00.000Z',
    endTime: '2026-08-12T03:00:00.000Z',
    status: 'ACTIVE',
    effectiveStatus: 'ACTIVE',
    isPast: false,
    vehicle: { id: 'v1', name: 'Ioniq 5' },
    notes: null,
    createdAt: null,
    updatedAt: null,
    ...over,
});

describe('ReservationsCard', () => {
    it('lists an upcoming reservation with its station and connector', () => {
        render(<ReservationsCard reservations={[build()]} />);

        expect(screen.getByText('Senayan Hub')).toBeInTheDocument();
        expect(screen.getByText(/CCS2/)).toBeInTheDocument();
        expect(screen.getByText('UPCOMING')).toBeInTheDocument();
    });

    it('separates past and cancelled reservations from upcoming ones', () => {
        render(
            <ReservationsCard
                reservations={[
                    build(),
                    build({ id: 'r2', effectiveStatus: 'EXPIRED', isPast: true }),
                    build({ id: 'r3', effectiveStatus: 'CANCELLED', status: 'CANCELLED' }),
                ]}
            />
        );

        expect(screen.getByText('UPCOMING')).toBeInTheDocument();
        expect(screen.getByText('PAST')).toBeInTheDocument();
        expect(screen.getByText('Reserved')).toBeInTheDocument();
        expect(screen.getByText('Passed')).toBeInTheDocument();
        expect(screen.getByText('Cancelled')).toBeInTheDocument();
    });

    // The backend counts reservation capacity against the connector's total
    // `ports` and never touches `availablePorts`, which is what charging sessions
    // decrement. A 2-port connector can therefore carry two reservations and two
    // walk-up sessions at once. Implying a held slot would be the product making
    // a promise it has no mechanism to keep, and the person who discovers that is
    // standing at a full charger.
    it('says plainly that a reservation does not hold the port', () => {
        render(<ReservationsCard reservations={[build()]} />);

        expect(screen.getByText(/not the port itself/i)).toBeInTheDocument();
    });

    it('does not make that claim when there is nothing upcoming', () => {
        render(
            <ReservationsCard
                reservations={[build({ effectiveStatus: 'EXPIRED', isPast: true })]}
            />
        );

        expect(screen.queryByText(/not the port itself/i)).not.toBeInTheDocument();
    });

    it('offers cancel only on upcoming reservations', () => {
        const onCancel = vi.fn();
        render(
            <ReservationsCard
                reservations={[
                    build(),
                    build({ id: 'r2', effectiveStatus: 'EXPIRED', isPast: true }),
                ]}
                onCancel={onCancel}
            />
        );

        const buttons = screen.getAllByRole('button', { name: 'Cancel' });
        expect(buttons).toHaveLength(1);

        fireEvent.click(buttons[0]);
        expect(onCancel).toHaveBeenCalledWith(expect.objectContaining({ id: 'r1' }));
    });

    it('disables the button for the reservation being cancelled', () => {
        render(
            <ReservationsCard
                reservations={[build()]}
                cancellingId="r1"
                onCancel={vi.fn()}
            />
        );

        expect(screen.getByRole('button', { name: 'Cancelling…' })).toBeDisabled();
    });

    it('shows skeletons while loading rather than an empty message', () => {
        render(<ReservationsCard reservations={[]} loading />);

        expect(screen.getByTestId('reservations-loading')).toBeInTheDocument();
        expect(
            screen.queryByText('You have no reservations yet.')
        ).not.toBeInTheDocument();
    });

    it('shows an error instead of claiming there are none', () => {
        render(<ReservationsCard reservations={[]} error="boom" />);

        expect(screen.getByText('boom')).toBeInTheDocument();
        expect(
            screen.queryByText('You have no reservations yet.')
        ).not.toBeInTheDocument();
    });

    it('shows the empty state only for a completed, genuinely empty load', () => {
        render(<ReservationsCard reservations={[]} />);

        expect(screen.getByText('You have no reservations yet.')).toBeInTheDocument();
    });

    it('renders reservations as a list for assistive tech', () => {
        render(<ReservationsCard reservations={[build()]} />);

        expect(screen.getAllByRole('listitem')).toHaveLength(1);
    });
});
