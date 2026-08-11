import { describe, it, expect } from 'vitest';
import { stationFormSchema, type StationFormValues } from '../schemas';
import { buildStationPayload } from '../../pages/AddStation/stationFormUtils';

const validValues: StationFormValues = {
    name: 'Test Station',
    address: '123 Test St',
    status: 'AVAILABLE',
    lat: '10',
    lng: '20',
    connectors: [
        { id: 'c1', type: 'CCS2', powerKW: '50', ports: '2', availablePorts: '1' },
    ],
    pricing: {
        currency: 'USD',
        perKwh: '0.3',
        perMinute: '',
        parkingFee: '',
        fastPerKwh: '',
        ultraFastPerKwh: '',
    },
    amenities: 'Cafe, Wi-Fi',
    photos: [{ id: 'p1', label: 'Front', gradient: 'linear-gradient(...)' }],
    notes: 'note',
};

const firstError = (values: StationFormValues): string | undefined => {
    const result = stationFormSchema.safeParse(values);
    return result.success ? undefined : result.error.issues[0].message;
};

describe('stationFormSchema', () => {
    it('accepts valid values', () => {
        expect(stationFormSchema.safeParse(validValues).success).toBe(true);
    });

    it('requires a name', () => {
        expect(firstError({ ...validValues, name: '  ' })).toBe(
            'Station name is required.'
        );
    });

    it('requires an address', () => {
        expect(firstError({ ...validValues, address: '' })).toBe(
            'Address is required.'
        );
    });

    it('requires valid lat/lng', () => {
        expect(firstError({ ...validValues, lat: 'abc' })).toBe(
            'Latitude and longitude must be valid numbers.'
        );
        expect(firstError({ ...validValues, lng: '' })).toBe(
            'Latitude and longitude must be valid numbers.'
        );
    });

    it('requires at least one valid connector', () => {
        expect(firstError({ ...validValues, connectors: [] })).toBe(
            'Add at least one valid connector entry.'
        );
        expect(
            firstError({
                ...validValues,
                connectors: [
                    { id: 'c1', type: 'CCS2', powerKW: '0', ports: '2', availablePorts: '1' },
                ],
            })
        ).toBe('Add at least one valid connector entry.');
    });

    it('requires pricing currency and per kWh', () => {
        expect(
            firstError({
                ...validValues,
                pricing: { ...validValues.pricing, perKwh: '' },
            })
        ).toBe('Pricing currency and per kWh are required.');
        expect(
            firstError({
                ...validValues,
                pricing: { ...validValues.pricing, currency: '' },
            })
        ).toBe('Pricing currency and per kWh are required.');
    });
});

describe('buildStationPayload', () => {
    it('coerces drafts into a typed payload', () => {
        const payload = buildStationPayload(validValues);
        expect(payload).toMatchObject({
            name: 'Test Station',
            address: '123 Test St',
            status: 'AVAILABLE',
            lat: 10,
            lng: 20,
            connectors: [{ type: 'CCS2', powerKW: 50, ports: 2, availablePorts: 1 }],
            pricing: { currency: 'USD', perKwh: 0.3 },
            amenities: ['Cafe', 'Wi-Fi'],
            photos: [{ label: 'Front', gradient: 'linear-gradient(...)' }],
            notes: 'note',
        });
        expect(typeof payload.lastUpdatedISO).toBe('string');
    });

    it('clamps availablePorts to ports and drops photos missing label/gradient', () => {
        const payload = buildStationPayload({
            ...validValues,
            connectors: [
                { id: 'c1', type: 'CCS2', powerKW: '50', ports: '2', availablePorts: '5' },
            ],
            photos: [{ id: 'p1', label: 'Front', gradient: '' }],
        });
        expect(payload.connectors[0].availablePorts).toBe(2);
        expect(payload.photos).toEqual([]);
    });

    // This previously asserted notes === null for a blank field. express-validator's
    // .optional() skips only `undefined`, so a null reached .isString() and failed:
    // every station create/edit with an empty Notes box 422'd, with an error that
    // named no field. The key is now omitted instead.
    it('omits empty perMinute/parkingFee and omits a blank notes entirely', () => {
        const payload = buildStationPayload({
            ...validValues,
            notes: '   ',
            pricing: { ...validValues.pricing, perMinute: '', parkingFee: '' },
        });
        expect(payload.pricing).not.toHaveProperty('perMinute');
        expect(payload.pricing).not.toHaveProperty('parkingFee');
        expect(payload).not.toHaveProperty('notes');
    });

    it('still sends notes when the field has content', () => {
        const payload = buildStationPayload({ ...validValues, notes: '  hello  ' });
        expect(payload.notes).toBe('hello');
    });

    // The form had no inputs for the FAST / ULTRA_FAST rates, so every admin save
    // submitted a pricing object without them. Combined with the server replacing
    // the pricing subdocument wholesale, that deleted both rates on every edit and
    // silently billed premium sessions at the base rate.
    it('sends the fast and ultra-fast rates when provided', () => {
        const payload = buildStationPayload({
            ...validValues,
            pricing: {
                ...validValues.pricing,
                fastPerKwh: '3200',
                ultraFastPerKwh: '4100',
            },
        });
        expect(payload.pricing.fastPerKwh).toBe(3200);
        expect(payload.pricing.ultraFastPerKwh).toBe(4100);
    });

    it('omits the premium tiers when their fields are blank', () => {
        const payload = buildStationPayload({
            ...validValues,
            pricing: { ...validValues.pricing, fastPerKwh: '', ultraFastPerKwh: '  ' },
        });
        expect(payload.pricing).not.toHaveProperty('fastPerKwh');
        expect(payload.pricing).not.toHaveProperty('ultraFastPerKwh');
    });

    it('rejects a negative premium rate', () => {
        const result = stationFormSchema.safeParse({
            ...validValues,
            pricing: { ...validValues.pricing, fastPerKwh: '-1', ultraFastPerKwh: '' },
        });
        expect(result.success).toBe(false);
    });
});
