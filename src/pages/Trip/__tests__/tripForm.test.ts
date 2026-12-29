import { describe, expect, it } from 'vitest';
import type { UserCar } from '../../../features/auth/authSlice';
import type { SavedTrip } from '../../../api/trips';
import { EMPTY_FORM, fillIn, formOfTrip, readForm, type TripFormState } from '../tripForm';

const A = { lat: -6.2, lng: 106.8, label: 'Jakarta' };
const B = { lat: -6.9, lng: 107.6, label: 'Bandung' };
const car: UserCar = {
    id: 'c1',
    name: 'Tesla',
    connectorTypes: ['CCS2'],
    minKW: 11,
    batteryCapacity: 75,
    batteryPercent: 41.6,
};

const form = (over: Partial<TripFormState> = {}, used: UserCar | null = car) =>
    fillIn({ ...EMPTY_FORM, origin: A, destination: B, ...over }, used);

describe('the trip form', () => {
    it('starts from the car in use', () => {
        expect(form()).toMatchObject({
            startBatteryPercent: '42',
            minPowerKW: '11',
            connectorTypes: ['CCS2'],
            bufferPercent: '10',
            chargeToPercent: '80',
        });
    });

    it('starts from a full battery without a car', () => {
        expect(form({}, null)).toMatchObject({ startBatteryPercent: '100', minPowerKW: '0', connectorTypes: [] });
    });

    // It was taken to be full, so the plan could leave somebody stranded.
    it('asks for the battery level of a car nobody knows it of', () => {
        const unknown = { ...car, batteryPercent: null };
        expect(form({}, unknown).startBatteryPercent).toBe('');
        expect(readForm(form({}, unknown), unknown)).toEqual({
            errors: { startBatteryPercent: 'Enter a number from 0 to 100.' },
        });
        expect(readForm(form({ startBatteryPercent: '35' }, unknown), unknown)).toMatchObject({
            input: { startBatteryPercent: 35 },
        });
    });

    it('asks for it too when what is known is from hours ago', () => {
        const from = (hours: number) => ({
            ...car,
            lastBatteryUpdatedAt: new Date(Date.now() - hours * 3_600_000).toISOString(),
        });
        expect(form({}, from(1)).startBatteryPercent).toBe('42');
        expect(form({}, from(5)).startBatteryPercent).toBe('');
    });

    it('keeps what the person changed', () => {
        expect(form({ startBatteryPercent: '100', connectorTypes: ['Type2'] })).toMatchObject({
            startBatteryPercent: '100',
            connectorTypes: ['Type2'],
        });
    });

    it('asks the planner for exactly what is on screen', () => {
        expect(readForm(form(), car)).toEqual({
            input: {
                origin: A,
                destination: B,
                vehicleId: 'c1',
                rangeKm: undefined,
                startBatteryPercent: 42,
                bufferPercent: 10,
                chargeToPercent: 80,
                minPowerKW: 11,
                maxDetourKm: 25,
                efficiencyKwhPer100Km: 18,
                connectorTypes: ['CCS2'],
            },
        });
    });

    it('needs both ends of the trip', () => {
        expect(readForm(form({ origin: null, destination: null }), car)).toEqual({
            errors: { origin: 'Choose where you start.', destination: 'Choose where you are going.' },
        });
    });

    it('needs a range when the car cannot tell', () => {
        const wanted = { errors: { rangeKm: 'Enter a number from 1 to 2000.' } };
        expect(readForm(form({}, null), null)).toEqual(wanted);
        const unknown = { ...car, batteryCapacity: null };
        expect(readForm(form({}, unknown), unknown)).toEqual(wanted);
        expect(readForm(form({ rangeKm: '300' }, null), null)).toMatchObject({ input: { rangeKm: 300 } });
    });

    it('explains a number that makes no sense', () => {
        expect(readForm(form({ startBatteryPercent: '140', maxDetourKm: '-1' }), car)).toEqual({
            errors: {
                startBatteryPercent: 'Enter a number from 0 to 100.',
                maxDetourKm: 'Enter a number from 0 to 200.',
            },
        });
        expect(readForm(form({ bufferPercent: '80', chargeToPercent: '80' }), car)).toEqual({
            errors: { chargeToPercent: 'This has to be higher than the reserve.' },
        });
    });
});

describe('a saved trip', () => {
    const trip = {
        id: 't1',
        origin: A,
        destination: B,
        vehicle: 'c1',
        fullRangeKm: 416.67,
        startBatteryPercent: 90,
        bufferPercent: 15,
        chargeToPercent: 85,
        minPowerKW: 50,
        maxDetourKm: 10,
        allowedConnectorTypes: ['CCS2', 'Tesla'],
    } as unknown as SavedTrip;

    it('is planned again the way it was saved', () => {
        expect(formOfTrip(trip, [car])).toMatchObject({
            origin: A,
            destination: B,
            vehicleId: 'c1',
            rangeKm: '417',
            startBatteryPercent: '90',
            bufferPercent: '15',
            chargeToPercent: '85',
            minPowerKW: '50',
            maxDetourKm: '10',
            connectorTypes: ['CCS2'],
        });
    });

    it('does not make up a battery level it was saved without', () => {
        const old = { ...trip, startBatteryPercent: undefined } as unknown as SavedTrip;
        expect(formOfTrip(old, [car]).startBatteryPercent).toBe('');
    });

    it('still works after its car was removed', () => {
        expect(formOfTrip(trip, []).vehicleId).toBe('');
    });
});
