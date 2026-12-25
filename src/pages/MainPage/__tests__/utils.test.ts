import { describe, it, expect } from 'vitest';
import {
    buildMapsUrl,
    countActiveFilters,
    filterSummary,
    isDemoStation,
    pointsToFrame,
    stationPrice,
} from '../utils';

describe('buildMapsUrl', () => {
    // It used to open a search for the bare coordinates, which shows a pin with no
    // name. Someone tapping this wants to drive there.
    it('opens directions to the station', () => {
        expect(buildMapsUrl(-6.2009, 106.8167)).toBe(
            'https://www.google.com/maps/dir/?api=1&destination=-6.2009,106.8167'
        );
    });

    it('works anywhere on the map', () => {
        expect(buildMapsUrl(51.5074, 0.1278)).toContain('destination=51.5074,0.1278');
        expect(buildMapsUrl(0, 0)).toContain('destination=0,0');
    });
});

describe('stationPrice', () => {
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

describe('isDemoStation', () => {
    it('detects the demo name marker', () => {
        expect(isDemoStation({ name: 'Fast Charge Hub (Demo · AVAILABLE)' })).toBe(
            true
        );
    });

    it('detects the demo notes marker', () => {
        expect(
            isDemoStation({ name: 'Anything', notes: 'Demo station — shown so…' })
        ).toBe(true);
    });

    it('returns false for real stations', () => {
        expect(isDemoStation({ name: 'Central Plaza', notes: 'Open 24/7' })).toBe(
            false
        );
        expect(isDemoStation({ name: 'Central Plaza' })).toBe(false);
        expect(isDemoStation({})).toBe(false);
    });
});
