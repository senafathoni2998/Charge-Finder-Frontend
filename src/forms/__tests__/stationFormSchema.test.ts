import { describe, expect, it } from 'vitest';
import { buildStationPayload } from '../../pages/AddStation/stationFormUtils';
import { stationFormSchema, type StationFormValues } from '../schemas';

const connector = { type: 'CCS2', powerKW: '50', ports: '2', availablePorts: '1' } as const;
const validValues: StationFormValues = {
    name: 'Test Station',
    status: 'AVAILABLE',
    place: { lat: -6.2, lng: 106.8 },
    address: '123 Test St',
    connectors: [connector],
    pricing: {
        currency: 'IDR',
        perKwh: '2.500',
        fastPerKwh: '',
        ultraFastPerKwh: '',
        fastServiceFee: '',
        ultraFastServiceFee: '',
        perMinute: '',
        parkingFee: '',
    },
    amenities: 'Cafe, Wi-Fi',
    notes: 'note',
};

/** What is wrong, by field. */
const problems = (changes: object) => {
    const result = stationFormSchema.safeParse({ ...validValues, ...changes });
    return Object.fromEntries(
        (result.error?.issues ?? []).map((issue) => [issue.path.join('.'), issue.message])
    );
};
const withPrice = (price: Partial<StationFormValues['pricing']>) => ({
    pricing: { ...validValues.pricing, ...price },
});

describe('stationFormSchema', () => {
    it('accepts valid values', () => {
        expect(problems({})).toEqual({});
    });

    it('requires a name, a place and an address', () => {
        expect(problems({ name: '  ', place: null, address: '' })).toEqual({
            name: 'Station name is required.',
            place: 'Choose where the station is.',
            address: 'Address is required.',
        });
        expect(problems({ place: undefined })).toEqual({ place: 'Choose where the station is.' });
    });

    it('checks every number of a connector', () => {
        const above0 = 'Enter a number above 0.';
        const free = 'Enter 0 up to the number of ports.';
        expect(problems({ connectors: [{ ...connector, powerKW: '0', ports: '' }] })).toEqual({
            'connectors.0.powerKW': above0,
            'connectors.0.ports': above0,
            'connectors.0.availablePorts': free,
        });
        for (const availablePorts of ['', '-1', '3']) {
            expect(problems({ connectors: [{ ...connector, availablePorts }] })).toEqual({
                'connectors.0.availablePorts': free,
            });
        }
        expect(problems({ connectors: [{ ...connector, availablePorts: '0' }] })).toEqual({});
    });

    it('requires a price per kWh, and only that one', () => {
        for (const perKwh of ['', '0', 'gratis']) {
            expect(problems(withPrice({ perKwh }))).toEqual({
                'pricing.perKwh': 'Enter a price above 0.',
            });
        }
        const wrong = { fastPerKwh: '-1', perMinute: 'x', fastServiceFee: '-1', ultraFastServiceFee: 'x' };
        expect(problems(withPrice(wrong))).toEqual(
            Object.fromEntries(
                Object.keys(wrong).map((name) => [`pricing.${name}`, 'Enter a price, or leave it empty.'])
            )
        );
        expect(problems(withPrice({ fastPerKwh: ' ', ultraFastPerKwh: '3.000,5' }))).toEqual({});
    });
});

describe('buildStationPayload', () => {
    const sent = (changes: object = {}) =>
        JSON.parse(JSON.stringify(buildStationPayload({ ...validValues, ...changes })));

    it('turns what was typed into what the server stores', () => {
        expect(sent()).toEqual({
            name: 'Test Station',
            address: '123 Test St',
            status: 'AVAILABLE',
            lat: -6.2,
            lng: 106.8,
            connectors: [{ type: 'CCS2', powerKW: 50, ports: 2, availablePorts: 1 }],
            // Only the prices that are there. A null is refused, and an empty rate once
            // removed the faster ones from the station.
            pricing: { currency: 'IDR', perKwh: 2500 },
            amenities: ['Cafe', 'Wi-Fi'],
            notes: 'note',
            lastUpdatedISO: expect.any(String),
        });
    });

    it('sends the other prices when there are any', () => {
        const prices = {
            fastPerKwh: '3.200',
            ultraFastPerKwh: '4100',
            fastServiceFee: '25.000',
            ultraFastServiceFee: '57000',
            parkingFee: ' Gratis ',
        };
        expect(sent(withPrice(prices)).pricing).toEqual({
            currency: 'IDR',
            perKwh: 2500,
            fastPerKwh: 3200,
            ultraFastPerKwh: 4100,
            fastServiceFee: 25_000,
            ultraFastServiceFee: 57_000,
            parkingFee: 'Gratis',
        });
    });
});
