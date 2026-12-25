import { afterEach, describe, expect, it } from 'vitest';
import i18n from '../../i18n';
import { formatPrice, parsePrice } from '../price';

describe('parsePrice', () => {
    // Prices had a number field, where "2.500" is two and a half rupiah.
    it('takes a dot or a comma with three digits after it for thousands', () => {
        expect(parsePrice('2.500')).toBe(2500);
        expect(parsePrice('2,500')).toBe(2500);
        expect(parsePrice('1.250.000')).toBe(1250000);
        expect(parsePrice(' Rp 2.500 ')).toBe(2500);
        expect(parsePrice('2500')).toBe(2500);
    });

    it('takes any other for the fraction', () => {
        expect(parsePrice('2.466,78')).toBe(2466.78);
        expect(parsePrice('2,466.78')).toBe(2466.78);
        expect(parsePrice('2466,5')).toBe(2466.5);
        expect(parsePrice('0,305')).toBe(0.305);
    });

    it('is not a number for anything else', () => {
        for (const text of ['', ' ', 'gratis', '-5', '1.2.3', '2.500.00']) {
            expect(parsePrice(text), text).toBeNaN();
        }
    });
});

describe('formatPrice', () => {
    afterEach(() => i18n.changeLanguage('en'));

    it('writes a price that can be read back, in both languages', async () => {
        const prices = [0, 0.305, 150, 2500, 2466.78, 1234.567, 1250000];
        expect(prices.map((price) => parsePrice(formatPrice(price)))).toEqual(prices);
        expect(formatPrice(2500)).toBe('2,500');
        await i18n.changeLanguage('id');
        expect(prices.map((price) => parsePrice(formatPrice(price)))).toEqual(prices);
        expect(formatPrice(2500)).toBe('2.500');
    });
});
