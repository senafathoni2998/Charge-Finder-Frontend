import { fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { makeStation } from '../../__tests__/fixtures';
import { NO_SESSION, sessionFromTicket } from '../../chargingSession';
import ChargePanel from '../ChargePanel';

const bought = sessionFromTicket({
    id: 't1',
    chargingStatus: 'NOT_STARTED',
    ticketKwh: 20,
    chargingSpeed: 'FAST',
    amountIdr: 60000,
});

const withPayment = (payment: object) =>
    sessionFromTicket({
        id: 't1',
        chargingStatus: 'NOT_STARTED',
        ticketKwh: 20,
        chargingSpeed: 'FAST',
        amountIdr: 60000,
        payment,
    });

const setup = (over: Partial<ComponentProps<typeof ChargePanel>> = {}) => {
    const onAction = vi.fn();
    const onAnotherTicket = vi.fn();
    const onCancelTicket = vi.fn();
    render(
        <ChargePanel
            step="buy"
            station={makeStation()}
            session={NO_SESSION}
            docked={false}
            onAction={onAction}
            onAnotherTicket={onAnotherTicket}
            onCancelTicket={onCancelTicket}
            {...over}
        />
    );
    return { onAction, onAnotherTicket, onCancelTicket };
};

describe('ChargePanel', () => {
    // The page used to open with a dead "Start charging" button while the button that
    // did something, "Buy ticket", sat two cards further down.
    it('has one main button, and it does the next thing', () => {
        const { onAction } = setup();
        expect(screen.getAllByRole('button')).toHaveLength(1);
        fireEvent.click(screen.getByRole('button', { name: 'Buy ticket' }));
        expect(onAction).toHaveBeenCalledTimes(1);
        expect(screen.getByText(/2,700\/kWh/)).toBeInTheDocument();
    });

    it('shows what was bought, and lets it be changed', () => {
        const { onAnotherTicket } = setup({ step: 'start', session: bought });
        expect(screen.getByRole('button', { name: 'Start charging' })).toBeEnabled();
        expect(screen.getByText('20 kWh ticket, Fast')).toBeInTheDocument();
        expect(screen.getByText(/60,000/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Another ticket' }));
        expect(onAnotherTicket).toHaveBeenCalledTimes(1);
    });

    it.each([
        ['wait', /Every port is in use/],
        ['chargingElsewhere', /still charging at another station/],
    ] as const)('says why the button is off: %s', (step, reason) => {
        setup({ step, session: bought });
        expect(screen.getByRole('button', { name: 'Start charging' })).toBeDisabled();
        expect(screen.getByText(reason)).toBeInTheDocument();
    });

    it.each([
        ['login', 'Log in to charge'],
        ['addCar', 'Add your car'],
        ['noFit', 'Find another station'],
        ['offline', 'Find another station'],
        ['viewCharging', 'View charging'],
    ] as const)('offers a way forward: %s', (step, label) => {
        const { onAction } = setup({ step });
        fireEvent.click(screen.getByRole('button', { name: label }));
        expect(onAction).toHaveBeenCalledTimes(1);
    });

    it('mentions that a ticket can be bought while the station is full', () => {
        setup({
            station: makeStation({
                connectors: [{ type: 'CCS2', powerKW: 100, ports: 2, availablePorts: 0 }],
            }),
        });
        expect(screen.getByRole('button', { name: 'Buy ticket' })).toBeEnabled();
        expect(screen.getByText(/Every port is in use/)).toBeInTheDocument();
    });

    it('reassures a ticket holder when the station goes offline', () => {
        setup({ step: 'offline', session: bought });
        expect(screen.getByText(/ticket stays valid/)).toBeInTheDocument();
        // Changing it would mean buying again for a station that is down.
        expect(screen.queryByRole('button', { name: 'Another ticket' })).not.toBeInTheDocument();
    });

    describe('a ticket that is really paid', () => {
        it('can be paid until its time is up', () => {
            const expiresAt = new Date(2026, 11, 29, 14, 35).toISOString();
            const { onAction, onAnotherTicket } = setup({
                step: 'pay',
                session: withPayment({ status: 'PENDING', url: 'https://pay.test/1', expiresAt }),
            });
            expect(screen.getByText(/60,000, not paid yet/)).toBeInTheDocument();
            expect(screen.getByText(/^Pay before 0?2:35\sPM/)).toBeInTheDocument();
            fireEvent.click(screen.getByRole('button', { name: 'Pay now' }));
            expect(onAction).toHaveBeenCalledTimes(1);
            fireEvent.click(screen.getByRole('button', { name: 'Another ticket' }));
            expect(onAnotherTicket).toHaveBeenCalledTimes(1);
        });

        // The server does not sell another one before this one is used.
        it('can be cancelled once it is paid, but not replaced', () => {
            const { onCancelTicket } = setup({
                step: 'start',
                session: withPayment({ status: 'PAID', method: 'qris' }),
            });
            expect(screen.getByText(/60,000, paid/)).toBeInTheDocument();
            expect(screen.queryByRole('button', { name: 'Another ticket' })).not.toBeInTheDocument();
            fireEvent.click(screen.getByRole('button', { name: 'Cancel ticket' }));
            expect(onCancelTicket).toHaveBeenCalledTimes(1);
        });

        it('can be cancelled at a station that is offline', () => {
            setup({ step: 'offline', session: withPayment({ status: 'PAID' }) });
            expect(screen.getByRole('button', { name: 'Cancel ticket' })).toBeInTheDocument();
        });

        it('is not something to cancel when it is a simulation', () => {
            setup({ step: 'start', session: bought });
            expect(screen.queryByRole('button', { name: 'Cancel ticket' })).not.toBeInTheDocument();
            expect(screen.queryByText(/paid/)).not.toBeInTheDocument();
        });
    });

    it('shows how charging is going', () => {
        setup({
            step: 'viewCharging',
            session: sessionFromTicket({
                id: 't1',
                chargingStatus: 'IN_PROGRESS',
                progressPercent: 50,
                batteryPercentage: 62,
                ticketKwh: 20,
            }),
        });
        expect(screen.getByText('Battery 62%')).toBeInTheDocument();
        expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
    });

    it('cannot be pressed while the ticket is being looked up', () => {
        setup({ step: 'checking' });
        expect(screen.getByRole('button', { name: /Checking/ })).toBeDisabled();
    });
});
