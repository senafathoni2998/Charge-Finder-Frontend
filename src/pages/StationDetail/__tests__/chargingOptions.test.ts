import { describe, expect, it } from 'vitest';
import type { Connector } from '../../../models/model';
import { kwhToFull, pickConnector, speedsFor, usableConnectors } from '../chargingOptions';
import { makeCar } from './fixtures';

const c = (type: Connector['type'], powerKW: number, availablePorts = 1): Connector => ({
    type,
    powerKW,
    ports: 2,
    availablePorts,
});

describe('speedsFor', () => {
    // A 22 kW station offered "Ultra fast", quoted a price for it, and the server
    // refused the ticket.
    it('offers only the speeds the station can deliver', () => {
        expect(speedsFor([c('Type2', 22)], [])).toEqual(['NORMAL']);
        expect(speedsFor([c('CCS2', 60)], [])).toEqual(['NORMAL', 'FAST']);
        expect(speedsFor([c('CCS2', 150)], [])).toEqual(['NORMAL', 'FAST', 'ULTRA_FAST']);
    });

    it('looks only at the plugs that fit the car', () => {
        const connectors = [c('CCS2', 150), c('Type2', 22)];
        expect(speedsFor(connectors, ['Type2'])).toEqual(['NORMAL']);
        expect(speedsFor(connectors, ['CHAdeMO'])).toEqual([]);
    });
});

describe('usableConnectors', () => {
    it('keeps the plugs that fit the car and are strong enough', () => {
        const connectors = [c('CCS2', 100), c('Type2', 22), c('CHAdeMO', 50)];
        expect(
            usableConnectors(connectors, ['CCS2', 'Type2'], 'FAST').map((x) => x.type)
        ).toEqual(['CCS2']);
    });
});

describe('pickConnector', () => {
    it('prefers a plug with a free port, then the stronger one', () => {
        const car = ['Type2', 'CCS2'] as const;
        expect(pickConnector([c('Type2', 22), c('CCS2', 100)], [...car], 'NORMAL')).toBe('CCS2');
        expect(pickConnector([c('Type2', 22), c('CCS2', 100, 0)], [...car], 'NORMAL')).toBe('Type2');
    });

    it('returns nothing when no plug qualifies', () => {
        expect(pickConnector([c('Type2', 22)], ['CCS2'], 'NORMAL')).toBeUndefined();
    });
});

describe('kwhToFull', () => {
    const car = (batteryCapacity: number | null, batteryPercent: number | null) =>
        makeCar({ batteryCapacity, batteryPercent });

    it('works out what fills the battery', () => {
        expect(kwhToFull(car(60, 40))).toBe(36);
        expect(kwhToFull(car(77.4, 55))).toBe(34.8);
    });

    // It had no answer for less than 1 kWh, and then 20 kWh was suggested.
    it('knows how little that is when the battery is nearly full', () => {
        expect(kwhToFull(car(60, 99))).toBe(0.6);
        expect(kwhToFull(car(60, 100))).toBe(0);
    });

    it('has no answer without a battery reading', () => {
        expect(kwhToFull(car(null, 40))).toBeNull();
        expect(kwhToFull(car(60, null))).toBeNull();
        expect(kwhToFull(null)).toBeNull();
    });
});
