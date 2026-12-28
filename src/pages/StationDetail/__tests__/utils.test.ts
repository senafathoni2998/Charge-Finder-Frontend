import { describe, it, expect } from 'vitest';
import i18n from '../../../i18n';
import { formatKwh, getSharePayload, parseAmount } from '../utils';
import type { Station } from '../types';

describe('StationDetail utils', () => {
    describe('getSharePayload', () => {
        const mockStation: Station = {
            id: 'st-001',
            name: 'Test Station',
            address: '123 Test St',
            lat: -6.2,
            lng: 106.8167,
            status: 'AVAILABLE',
            connectors: [],
            photos: [],
            amenities: [],
            pricing: {
                currency: 'IDR',
                perKwh: 1000,
            },
            lastUpdatedISO: '2026-12-01T00:00:00Z',
        };

        // It pointed at Google Maps, where nobody can see what is free or what it costs.
        it('links to the station page in the app', () => {
            const result = getSharePayload(mockStation);
            expect(result).toEqual({
                title: 'Test Station',
                text: 'Test Station, 123 Test St',
                url: `${window.location.origin}/station/st-001`,
            });
        });

        it('should handle special characters in station name', () => {
            const stationWithSpecialChars: Station = {
                ...mockStation,
                name: 'Station & Café',
            };
            const result = getSharePayload(stationWithSpecialChars);
            expect(result.title).toBe('Station & Café');
        });

        it('leaves out an empty address', () => {
            expect(getSharePayload({ ...mockStation, address: '' }).text).toBe('Test Station');
        });
    });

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
});
