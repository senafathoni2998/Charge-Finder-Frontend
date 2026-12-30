import { describe, it, expect } from 'vitest';
import {
    countActiveFilters,
    filterSummary,
    pointsToFrame,
    stationPrice,
} from '../utils';

describe('stationPrice', () => {
    it('is not known of every real station', () => {
        expect(stationPrice({ currency: 'IDR' })).toBeNull();
    });

    it('gives the price per kWh in the local format', () => {
        // Intl puts a non-breaking space after the currency.
        expect(stationPrice({ currency: 'IDR', perKwh: 2500 })?.replace(/\u00a0/g, ' ')).toBe(
            'IDR 2,500/kWh'
        );
    });

    it('gives nothing when the station has no price', () => {
        expect(stationPrice(undefined)).toBeNull();
        expect(stationPrice({ currency: 'IDR', perKwh: 0 })).toBeNull();
    });
});

describe('filterSummary', () => {
    const base = {
        radiusKm: 20,
        useCarFilter: false,
        connectorSet: new Set<any>(),
        minKW: 0,
        carName: 'Ioniq 5',
    };

    it('says in words what the filters are doing', () => {
        expect(filterSummary(base)).toBe('Within 20 km');
        expect(
            filterSummary({ ...base, connectorSet: new Set(['CCS2', 'Type2']), minKW: 50 })
        ).toBe('Within 20 km, CCS2 or Type2, from 50 kW');
    });

    it('names the car when the car decides the connector', () => {
        expect(
            filterSummary({
                ...base,
                useCarFilter: true,
                connectorSet: new Set(['CCS2']),
                minKW: 50,
            })
        ).toBe('Within 20 km, fits Ioniq 5');
    });
});

describe('countActiveFilters', () => {
    const untouched = {
        radiusKm: 20,
        useCarFilter: false,
        connectorSet: new Set<any>(),
        minKW: 0,
    };

    it('counts nothing for a new visitor', () => {
        expect(countActiveFilters(untouched)).toBe(0);
    });

    it('counts each filter once', () => {
        expect(
            countActiveFilters({
                ...untouched,
                radiusKm: 5,
                connectorSet: new Set(['CCS2', 'Type2']),
                minKW: 50,
            })
        ).toBe(3);
    });

    it('counts the car as one filter, not as the connector and power it brings', () => {
        expect(
            countActiveFilters({
                ...untouched,
                useCarFilter: true,
                connectorSet: new Set(['CCS2']),
                minKW: 50,
            })
        ).toBe(1);
    });
});

describe('pointsToFrame', () => {
    const at = (id: string, distanceKm: number | null) => ({ id, lat: 1, lng: 1, distanceKm });

    // Framing every station in the radius zoomed so far out that nothing around the
    // person could be told apart.
    it('frames the person with the few stations closest to them', () => {
        const stations = [9, 1, 8, 2, 7, 3, 4].map((km) => at(`s${km}`, km));
        const me = { lat: -6.2, lng: 106.8 };
        const points = pointsToFrame(stations, me);
        expect(points[0]).toEqual(me);
        expect(points.slice(1).map((p: any) => p.id)).toEqual(['s1', 's2', 's3', 's4', 's7']);
    });

    it('frames everything when it does not know where the person is', () => {
        const stations = [at('a', null), at('b', null)];
        expect(pointsToFrame(stations, null)).toEqual(stations);
    });
});
