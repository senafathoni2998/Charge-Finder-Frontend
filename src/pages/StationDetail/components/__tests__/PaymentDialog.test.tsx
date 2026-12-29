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
                    serviceFeeIdr: 0,
                    ticketKwh,
                    chargingSpeed,
                    tier: 'base',
                    payable: false,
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
            expectedAmountIdr: 97_200,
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

    it('says that somebody is really going to pay, and where', async () => {
        const quote = { amountIdr: 97_200, pricePerKwhIdr: 2700, serviceFeeIdr: 0, payable: true };
        fetchTicketQuote.mockResolvedValue({ ok: true, quote });
        const { onBuy } = setup();
        const pay = await screen.findByRole('button', { name: 'Pay' });
        expect(screen.getByText(/on a page of Midtrans, with a test card/)).toBeInTheDocument();
        expect(screen.queryByText(/No payment is taken/)).not.toBeInTheDocument();
        fireEvent.click(pay);
        expect(onBuy).toHaveBeenCalledTimes(1);
        await act(async () => {});
    });

    // It said "No payment is taken" each time, until the price was there.
    it('says nothing about paying before it knows, and stays with what it knows', async () => {
        const quote = { amountIdr: 97_200, pricePerKwhIdr: 2700, serviceFeeIdr: 0, payable: true };
        fetchTicketQuote.mockResolvedValue({ ok: true, quote });
        setup();
        expect(screen.queryByText(/No payment is taken|a page of Midtrans/)).not.toBeInTheDocument();
        await screen.findByText(/a page of Midtrans/);
        fireEvent.change(amount(), { target: { value: '' } });
        expect(screen.getByText(/a page of Midtrans/)).toBeInTheDocument();
        fetchTicketQuote.mockResolvedValue({ ok: false, error: 'No connection.' });
        fireEvent.change(amount(), { target: { value: '7' } });
        expect(await screen.findByText('No connection.')).toBeInTheDocument();
        expect(screen.getByText(/a page of Midtrans/)).toBeInTheDocument();
        expect(screen.queryByText(/No payment is taken/)).not.toBeInTheDocument();
    });

    it('says that nobody pays when that is so', async () => {
        setup();
        expect(await screen.findByText(/No payment is taken/)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Buy ticket' })).toBeInTheDocument();
        await act(async () => {});
    });

    // What does not fit is paid for, and lost.
    it('says so when it is more than the battery has room for', async () => {
        setup();
        expect(screen.getByText('Battery 40%')).toBeInTheDocument();
        fireEvent.change(amount(), { target: { value: '36,1' } });
        expect(
            screen.getByText('Your battery only has room for about 36 kWh. The rest would be lost.')
        ).toBeInTheDocument();
        fireEvent.change(amount(), { target: { value: '36' } });
        expect(screen.getByText('Battery 40%')).toBeInTheDocument();
        await act(async () => {});
    });

    // "Room for about 36 kWh" is no longer true after a day of driving.
    it('goes by no battery level from hours ago, and says how old it is', async () => {
        const lastBatteryUpdatedAt = new Date(Date.now() - 50 * 3_600_000).toISOString();
        setup({ cars: [makeCar({ lastBatteryUpdatedAt })] });
        expect(amount()).toHaveValue('20');
        expect(screen.getByText('Battery 40%, 2 days ago')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /^Until full/ })).not.toBeInTheDocument();
        fireEvent.change(amount(), { target: { value: '50' } });
        expect(screen.queryByText(/only has room for/)).not.toBeInTheDocument();
        await act(async () => {});
    });

    // 20 kWh was suggested for the 0.6 that fits, without a word about the rest.
    it('does not suggest more than fits in a battery that is nearly full', async () => {
        setup({ cars: [makeCar({ batteryPercent: 99 })] });
        expect(amount()).toHaveValue('0.6');
        expect(screen.getByRole('button', { name: 'Until full, 0.6 kWh' })).toBeInTheDocument();
        fireEvent.change(amount(), { target: { value: '20' } });
        expect(screen.getByText(/only has room for about 0.6 kWh/)).toBeInTheDocument();
        await act(async () => {});
    });

    it('says that a ticket for a full battery is for later', async () => {
        setup({ cars: [makeCar({ batteryPercent: 100 })] });
        expect(amount()).toHaveValue('20');
        expect(
            screen.getByText("This car's battery is full. You can use the ticket once it has gone down.")
        ).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Until full/ })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: '10 kWh' })).toBeInTheDocument();
        await act(async () => {});
    });

    // The receipt said "1.2 kWh" next to the price of 1.15.
    it('sells by the tenth of a kWh, and shows that', async () => {
        const { onBuy } = setup();
        fireEvent.change(amount(), { target: { value: '1,15' } });
        expect(amount()).toHaveValue('1,15');
        fireEvent.blur(amount());
        expect(amount()).toHaveValue('1.2');
        expect(await screen.findByText(/3,240/)).toBeInTheDocument();
        fireEvent.click(buyButton());
        expect(onBuy.mock.calls[0][0]).toMatchObject({ ticketKwh: 1.2, expectedAmountIdr: 3240 });
        await act(async () => {});
    });

    it('says how much of the price is the service fee', async () => {
        fetchTicketQuote.mockResolvedValue({
            ok: true,
            quote: { amountIdr: 122_200, pricePerKwhIdr: 2700, serviceFeeIdr: 25_000 },
        });
        setup();
        expect(await screen.findByText(/122,200/)).toBeInTheDocument();
        expect(screen.getByText(/^Includes a service fee of IDR.25,000$/)).toBeInTheDocument();
    });

    it('does not mention a service fee where there is none', async () => {
        setup();
        await screen.findByText(/97,200/);
        expect(screen.queryByText(/service fee/i)).not.toBeInTheDocument();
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

    // An admin changed the price while it was on screen, and the ticket was sold for
    // the new one.
    it('shows the new price when it was refused at the old one', async () => {
        const { onClose } = setup({
            onBuy: vi.fn().mockResolvedValue({ ok: false, error: 'The price has changed.' }),
        });
        await screen.findByText(/97,200/);
        fetchTicketQuote.mockResolvedValue({
            ok: true,
            quote: { amountIdr: 154_200, pricePerKwhIdr: 2700, serviceFeeIdr: 57_000 },
        });
        fireEvent.click(buyButton());
        expect(await screen.findByText(/154,200/)).toBeInTheDocument();
        expect(screen.getByText('The price has changed.')).toBeInTheDocument();
        expect(buyButton()).toBeEnabled();
        expect(onClose).not.toHaveBeenCalled();
    });

    it('does not say twice that there is no connection', async () => {
        setup({ onBuy: vi.fn().mockResolvedValue({ ok: false, error: 'No connection.' }) });
        await screen.findByText(/97,200/);
        fetchTicketQuote.mockResolvedValue({ ok: false, error: 'No connection.' });
        fireEvent.click(buyButton());
        fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
        await screen.findByRole('button', { name: 'Try again' });
        expect(screen.getAllByText('No connection.')).toHaveLength(1);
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
        // Passing by is not the same as typing something.
        fireEvent.blur(amount());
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
});
