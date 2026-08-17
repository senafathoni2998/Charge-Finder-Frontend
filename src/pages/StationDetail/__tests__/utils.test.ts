import { describe, it, expect } from 'vitest';
import { buildMapsUrl, getSharePayload } from '../utils';
import type { Station } from '../types';

describe('StationDetail utils', () => {
    describe('buildMapsUrl', () => {
        it('should build a Google Maps URL with coordinates', () => {
            const url = buildMapsUrl(-6.2, 106.8167);
            expect(url).toBe('https://www.google.com/maps/search/?api=1&query=-6.2,106.8167');
        });

        it('should build a Google Maps URL with positive coordinates', () => {
            const url = buildMapsUrl(40.7128, -74.006);
            expect(url).toBe('https://www.google.com/maps/search/?api=1&query=40.7128,-74.006');
        });

        it('should build a Google Maps URL with zero coordinates', () => {
            const url = buildMapsUrl(0, 0);
            expect(url).toBe('https://www.google.com/maps/search/?api=1&query=0,0');
        });
    });


    describe('getSharePayload', () => {
        const mockStation: Station = {
            id: 'st-001',
            name: 'Test Station',
            address: '123 Test St',
            lat: -6.2,
            lng: 106.8167,
            status: 'AVAILABLE',
            connectors: [],
            amenities: [],
            pricing: {
                currency: 'IDR',
                perKwh: 1000,
            },
        };

        it('should build share payload with title, text, and url', () => {
            const result = getSharePayload(mockStation);
            expect(result).toEqual({
                title: 'Test Station',
                text: 'Test Station — 123 Test St',
                url: 'https://www.google.com/maps/search/?api=1&query=-6.2,106.8167',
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

        it('should handle empty address', () => {
            const stationWithEmptyAddress: Station = {
                ...mockStation,
                address: '',
            };
            const result = getSharePayload(stationWithEmptyAddress);
            expect(result.text).toBe('Test Station — ');
        });
    });
});
