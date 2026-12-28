import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { SessionReceipt } from '../../utils/receipt';
import Receipt from '../Receipt';

const receipt = {
    ticketKwh: 20,
    deliveredKwh: 12.5,
    amountIdr: 85_000,
    pricePerKwhIdr: 3000,
    serviceFeeIdr: 25_000,
};

/** The rows as they are read: "Total IDR 85,000". */
const rows = (over: Partial<SessionReceipt> = {}) => {
    const { container } = render(<Receipt receipt={{ ...receipt, ...over }} />);
    return [...container.querySelectorAll('dl > div')].map((row) =>
        [...row.children].map((cell) => cell.textContent?.replace(/\s/g, ' ')).join(': ')
    );
};

describe('Receipt', () => {
    it('adds up to the total', () => {
        expect(rows()).toEqual([
            'Delivered: 12.5 kWh',
            'Ticket, 20 kWh × IDR 3,000: IDR 60,000',
            'Service fee: IDR 25,000',
            'Total: IDR 85,000',
        ]);
    });

    it('leaves out a fee that there is not', () => {
        expect(rows({ serviceFeeIdr: 0, amountIdr: 60_000 })).toEqual([
            'Delivered: 12.5 kWh',
            'Ticket, 20 kWh × IDR 3,000: IDR 60,000',
            'Total: IDR 60,000',
        ]);
    });

    it('says that nobody was charged', () => {
        rows();
        expect(screen.getByText(/No payment is taken/)).toBeInTheDocument();
    });

    it.each([
        ['qris', 'Paid with QRIS'],
        ['credit_card', 'Paid with a card'],
        ['something_new', 'Paid'],
    ])('says how it was paid, and that it was a test: %s', (paymentMethod, text) => {
        rows({ paymentMethod });
        expect(
            screen.getByText(`${text} through Midtrans, in test mode. No real money was taken.`)
        ).toBeInTheDocument();
        expect(screen.queryByText(/No payment is taken/)).not.toBeInTheDocument();
    });
});
