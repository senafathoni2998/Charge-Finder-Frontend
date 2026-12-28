import { describe, expect, it } from 'vitest';
import { receiptOf } from '../receipt';

const receipt = {
    ticketKwh: 20,
    deliveredKwh: 12.5,
    amountIdr: 85_000,
    pricePerKwhIdr: 3000,
    serviceFeeIdr: 25_000,
};
const session = { outcome: 'COMPLETED', ...receipt };

describe('receiptOf', () => {
    it('is what was delivered, and what it cost', () => {
        expect(receiptOf(session)).toEqual(receipt);
    });

    it('knows a session that was free from one without a price', () => {
        expect(receiptOf({ ...session, amountIdr: 0, pricePerKwhIdr: 0 })).toMatchObject({ amountIdr: 0 });
        expect(receiptOf({ ...session, amountIdr: undefined })).toBeNull();
    });

    it.each(['ticketKwh', 'deliveredKwh', 'pricePerKwhIdr'])('needs %s', (field) => {
        expect(receiptOf({ ...session, [field]: null })).toBeNull();
    });

    it('knows how it was paid, if it was', () => {
        expect(receiptOf({ ...session, paymentMethod: 'qris' })).toEqual({ ...receipt, paymentMethod: 'qris' });
        expect(receiptOf({ ...session, paymentMethod: 5 })).toEqual(receipt);
    });

    // Bought before there were service fees, and used after that.
    it('has no fee when the ticket does not mention one', () => {
        expect(receiptOf({ ...session, serviceFeeIdr: undefined })).toEqual({ ...receipt, serviceFeeIdr: 0 });
    });
});
