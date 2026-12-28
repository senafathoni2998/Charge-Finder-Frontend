import { describe, expect, it } from 'vitest';
import type { Station } from '../../../models/model';
import { buildEditStationDefaults, buildStationChanges, withFreePorts } from '../utils';

const station: Station = {
    id: 's1',
    name: 'Test Station',
    address: '123 Test St',
    status: 'AVAILABLE',
    lat: -6.186812345,
    lng: 106.823,
    connectors: [{ type: 'Type2', powerKW: 22, ports: 2, availablePorts: 1 }],
    photos: [{ label: 'Front', gradient: 'linear-gradient(red, blue)' }],
    pricing: { currency: 'IDR', perKwh: 2466.78 },
    amenities: [],
    lastUpdatedISO: '2025-01-24T10:00:00Z',
};

describe('buildEditStationDefaults', () => {
    it('shows an older station that has little to say', () => {
        const defaults = buildEditStationDefaults({ ...station, connectors: [] });
        expect(defaults.connectors).toEqual([
            { type: 'CCS2', powerKW: '50', ports: '2', availablePorts: '2' },
        ]);
        expect(defaults.pricing).toEqual({
            currency: 'IDR',
            perKwh: '2,466.78',
            fastPerKwh: '',
            ultraFastPerKwh: '',
            fastServiceFee: '',
            ultraFastServiceFee: '',
            perMinute: '',
            parkingFee: '',
        });
        expect([defaults.amenities, defaults.notes]).toEqual(['', '']);
    });
});

describe('withFreePorts', () => {
    const [type2] = station.connectors;
    const ccs = { type: 'CCS2' as const, powerKW: 100, ports: 4, availablePorts: 4 };
    const two = { ...station, connectors: [type2, ccs] };
    const free = (values: ReturnType<typeof withFreePorts>) =>
        values.connectors.map((connector) => connector.availablePorts);

    it('knows which connector is which after one is removed and one is added', () => {
        const values = buildEditStationDefaults(two);
        values.connectors.shift();
        values.connectors.push({ type: 'CCS2', powerKW: '50', ports: '2', availablePorts: '2' });
        const now = [type2, { ...ccs, availablePorts: 1 }];
        expect(free(withFreePorts(two, values, now))).toEqual(['1', '2']);
    });

    it('never has more free ports than there are', () => {
        const values = buildEditStationDefaults(two);
        values.connectors[1].ports = '2';
        expect(free(withFreePorts(two, values, [type2, ccs]))).toEqual(['1', '2']);
    });
});

describe('buildStationChanges', () => {
    // The place keeps its last decimals, and a price its fraction.
    it('finds nothing in a form that nobody touched', () => {
        expect(buildStationChanges(station, buildEditStationDefaults(station))).toEqual({
            lastUpdatedISO: expect.any(String),
        });
    });

    it('forgets only the price that is emptied', () => {
        const pricing = { ...station.pricing, fastPerKwh: 3000, ultraFastPerKwh: 3500 };
        const now = { ...station, pricing };
        const values = buildEditStationDefaults(now);
        values.pricing.ultraFastPerKwh = '';
        expect(buildStationChanges(now, values).pricing).toEqual({
            currency: 'IDR',
            perKwh: 2466.78,
            fastPerKwh: 3000,
            ultraFastPerKwh: null,
        });
    });

    it('forgets a service fee the same way, and keeps one of nothing', () => {
        const pricing = { ...station.pricing, fastServiceFee: 25_000, ultraFastServiceFee: 57_000 };
        const now = { ...station, pricing };
        const values = buildEditStationDefaults(now);
        expect(values.pricing).toMatchObject({ fastServiceFee: '25,000', ultraFastServiceFee: '57,000' });
        values.pricing.fastServiceFee = '';
        values.pricing.ultraFastServiceFee = '0';
        expect(buildStationChanges(now, values).pricing).toEqual({
            currency: 'IDR',
            perKwh: 2466.78,
            fastServiceFee: null,
            ultraFastServiceFee: 0,
        });
    });
});
