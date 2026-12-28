import { describe, expect, it } from 'vitest';
import i18n from '../../i18n';
import { formatKwh, parseAmount } from '../energy';

describe('amounts of energy', () => {
    it('are written in the active language and read back either way', async () => {
        expect(formatKwh(12.5)).toBe('12.5 kWh');
        await i18n.changeLanguage('id');
        expect(formatKwh(12.5)).toBe('12,5 kWh');
        await i18n.changeLanguage('en');
        expect(parseAmount('12,5')).toBe(12.5);
        expect(parseAmount(' 12.5 ')).toBe(12.5);
        expect(parseAmount('')).toBeNaN();
        expect(parseAmount('abc')).toBeNaN();
    });
});
