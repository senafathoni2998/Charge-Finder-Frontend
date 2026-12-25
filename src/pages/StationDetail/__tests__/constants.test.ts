import { describe, it, expect } from 'vitest';
import type { TFunction } from 'i18next';
import { getPaymentMethods } from '../constants';

// Fake translator that returns the exact English strings so the assertions can
// keep verifying the display text produced by the getters.
const EN: Record<string, string> = {
    'constants.payment.simulatedLabel': 'Simulated payment',
    'constants.payment.simulatedHelper':
        'No payment is taken — this session is a demonstration.',
};

const t = ((key: string) => EN[key] ?? key) as unknown as TFunction;

describe('StationDetail constants', () => {
    // Previously three fabricated methods — a saved Visa ending 4242, GoPay, and a
    // BCA transfer — none of which existed. No payment gateway is wired up at all,
    // and the chosen method was never even sent to the server. Offering a card the
    // user never registered is the kind of detail that reads as a real integration.
    it('offers a single, honest payment option', () => {
        const paymentMethods = getPaymentMethods(t);
        expect(paymentMethods).toHaveLength(1);
        expect(paymentMethods[0]).toMatchObject({
            id: 'simulated',
            label: 'Simulated payment',
            helper: 'No payment is taken — this session is a demonstration.',
        });
    });

    it('names no payment instrument the user has not registered', () => {
        const labels = getPaymentMethods(t)
            .flatMap((m) => [m.label, m.helper])
            .join(' ');
        expect(labels).not.toMatch(/visa|mastercard|gopay|ovo|dana|bca|\*{4}/i);
    });
});
