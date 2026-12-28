import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState, type ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchTicketQuote = vi.fn();
vi.mock('../../../../api/tickets', () => ({
    fetchTicketQuote: (...args: unknown[]) => fetchTicketQuote(...args),
}));

import { makeCar, makeStation } from '../../__tests__/fixtures';
import { buildTicketFromServer } from '../../parsing';
import PaymentDialog from '../PaymentDialog';

const setup = (over: Partial<ComponentProps<typeof PaymentDialog>> = {}) => {
    const onBuy = vi.fn().mockResolvedValue({ ok: true });
    const onClose = vi.fn();
    const cars = over.cars ?? [makeCar()];
    const Page = () => {
        const [carId, setCarId] = useState<string | null>(over.carId ?? cars[0]?.id ?? null);
        return (
            <PaymentDialog
                open
                station={makeStation()}
                ticket={null}
                onClose={onClose}
                onBuy={onBuy}
                {...over}
                cars={cars}
                carId={carId}
                onCarChange={setCarId}
            />
        );
    };
    render(<Page />);
    return { onBuy: (over.onBuy as typeof onBuy) ?? onBuy, onClose };
};
const amount = () => screen.getByRole('textbox', { name: 'Energy' });
const buyButton = () => screen.getByRole('button', { name: 'Buy ticket' });

describe('PaymentDialog', () => {
    beforeEach(() => {
        fetchTicketQuote.mockReset().mockImplementation(({ ticketKwh, chargingSpeed }) =>
            Promise.resolve({
                ok: true,
                quote: {
                    amountIdr: Math.round(ticketKwh * 2700),
                    currency: 'IDR',
                    exponent: 0,
                    pricePerKwhIdr: 2700,
                    ticketKwh,
                    chargingSpeed,
                    tier: 'base',
                },
            })
        );
    });

    it('suggests what fills the battery and buys at the quoted price', async () => {
        const { onBuy, onClose } = setup();
        // 60 kWh battery at 40%.
        expect(amount()).toHaveValue('36');
        expect(buyButton()).toBeDisabled();
        expect(await screen.findByText(/97,200/)).toBeInTheDocument();

        fireEvent.click(buyButton());
        expect(onBuy).toHaveBeenCalledWith({
            connectorType: 'CCS2',
            chargingSpeed: 'NORMAL',
            ticketKwh: 36,
        });
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    // The total was the previous amount's while the new one was being worked out, and
    // the button could already be pressed.
    it('does not sell before the price of the chosen amount is known', async () => {
        setup();
        await screen.findByText(/97,200/);
        fireEvent.change(amount(), { target: { value: '10' } });
        expect(screen.queryByText(/97,200/)).not.toBeInTheDocument();
        expect(screen.getByText('Working out the price…')).toBeInTheDocument();
        expect(buyButton()).toBeDisabled();
        expect(await screen.findByText(/27,000/)).toBeInTheDocument();
        expect(buyButton()).toBeEnabled();
    });

    it('understands a decimal comma and turns down amounts that cannot be sold', async () => {
        const { onBuy } = setup();
        for (const wrong of ['0', 'abc', '501', '']) {
            fireEvent.change(amount(), { target: { value: wrong } });
            expect(screen.getByText('Enter a number from 0.1 to 500 kWh.')).toBeInTheDocument();
            expect(buyButton()).toBeDisabled();
        }
        fireEvent.change(amount(), { target: { value: '12,5' } });
        await screen.findByText(/33,750/);
        fireEvent.click(buyButton());
        expect(onBuy.mock.calls[0][0].ticketKwh).toBe(12.5);
        await act(async () => {});
    });

    it('fills in an amount with one tap', async () => {
        setup();
        fireEvent.click(screen.getByRole('button', { name: '20 kWh' }));
        expect(amount()).toHaveValue('20');
        fireEvent.click(screen.getByRole('button', { name: /Until full/ }));
        expect(amount()).toHaveValue('36');
        await act(async () => {});
    });

    // A station without a fast charger offered "Ultra fast", quoted a price for it,
    // and then the purchase was refused.
    it('offers only the speeds this car can get here', () => {
        setup();
        expect(screen.getByRole('radio', { name: /Normal/ })).toBeChecked();
        expect(screen.getByRole('radio', { name: /^Fast/ })).toBeInTheDocument();
        expect(screen.queryByRole('radio', { name: /Ultra fast/ })).not.toBeInTheDocument();
    });

    it('shows the listed rate next to each speed that has one', () => {
        setup({
            station: makeStation({
                pricing: { currency: 'IDR', perKwh: 2700, fastPerKwh: 3500 },
            }),
        });
        expect(screen.getByText(/3,500\/kWh/)).toBeInTheDocument();
    });

    it('can price again after a failure', async () => {
        fetchTicketQuote.mockResolvedValueOnce({ ok: false, error: 'No price right now' });
        setup();
        expect(await screen.findByText('No price right now')).toBeInTheDocument();
        expect(buyButton()).toBeDisabled();
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(await screen.findByText(/97,200/)).toBeInTheDocument();
        expect(screen.queryByText('No price right now')).not.toBeInTheDocument();
    });

    it('stays open and says why when the purchase fails', async () => {
        const { onClose } = setup({
            onBuy: vi.fn().mockResolvedValue({ ok: false, error: 'Not possible now' }),
        });
        await screen.findByText(/97,200/);
        fireEvent.click(buyButton());
        expect(await screen.findByText('Not possible now')).toBeInTheDocument();
        expect(onClose).not.toHaveBeenCalled();
    });

    // Pressed away while it was being bought, nobody saw that it was refused.
    it('stays open until the purchase is through', async () => {
        const { onClose } = setup({ onBuy: vi.fn(() => new Promise<never>(() => {})) });
        await screen.findByText(/97,200/);
        fireEvent.click(buyButton());
        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
        expect(onClose).not.toHaveBeenCalled();
    });

    it('lets a driver with several cars say which one it is for', async () => {
        setup({
            cars: [
                makeCar(),
                makeCar({ id: 'v2', name: 'Kona', batteryPercent: 90 }),
                makeCar({ id: 'v3', name: 'Leaf', connectorTypes: ['CHAdeMO'] }),
            ],
        });
        fireEvent.mouseDown(screen.getByRole('combobox', { name: /^Car/ }));
        expect(screen.queryByRole('option', { name: 'Leaf' })).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole('option', { name: 'Kona' }));
        expect(amount()).toHaveValue('6');
        await act(async () => {});
    });

    // The old ticket used to come back once the new one was used up.
    it('starts from the current ticket when buying another', async () => {
        setup({
            ticket: buildTicketFromServer({ id: 't1', ticketKwh: 15, chargingSpeed: 'FAST' }),
        });
        expect(screen.getByRole('heading', { name: 'Buy another ticket' })).toBeInTheDocument();
        expect(amount()).toHaveValue('15');
        expect(screen.getByRole('radio', { name: /^Fast/ })).toBeChecked();
        expect(screen.getByText(/replaces your current ticket, which hasn't been used/)).toBeInTheDocument();
        await act(async () => {});
    });

    it('is open about the payment not being real', () => {
        setup();
        expect(screen.getByText(/No payment is taken/)).toBeInTheDocument();
    });
});
