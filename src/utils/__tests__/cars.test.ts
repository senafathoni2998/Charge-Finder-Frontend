import { describe, expect, it } from 'vitest';
import type { UserCar } from '../../features/auth/authSlice';
import type { Connector } from '../../models/model';
import {
    batteryAfter,
    batteryLevel,
    carFits,
    isBatteryRecent,
    isCarCharging,
    pickActiveCarId,
    toUserCar,
} from '../cars';

const connector = (type: Connector['type']): Connector => ({
    type,
    powerKW: 50,
    ports: 2,
    availablePorts: 1,
});

describe('batteryAfter', () => {
    const car = { batteryPercent: 50, batteryCapacity: 72, lastBatteryUpdatedAt: null } as UserCar;

    // 18 kWh for 100 km, a quarter of this battery.
    it('takes off what the drive needs', () => {
        expect(batteryAfter(car, 100)).toBe(25);
        expect(batteryAfter(car, 0)).toBe(50);
    });

    it('goes below zero when it is not enough', () => {
        expect(batteryAfter(car, 240)).toBe(-10);
    });

    it.each([
        ['there is no car', null],
        ['nobody said what is in it', { ...car, batteryPercent: null }],
        ['nobody knows how large it is', { ...car, batteryCapacity: null }],
        ['that was hours ago', { ...car, lastBatteryUpdatedAt: '2026-01-01T00:00:00Z' }],
        ['it is being charged', { ...car, chargingStatus: 'CHARGING' }],
    ])('is not known when %s', (_, other) => {
        expect(batteryAfter(other, 100)).toBeNull();
    });
});

describe('toUserCar', () => {
    it('reads a vehicle as the server sends it', () => {
        expect(
            toUserCar({
                id: 'v1',
                name: ' Ioniq 5 ',
                connector_type: ['CCS2'],
                min_power: 11,
                batteryCapacity: 58,
                batteryPercent: 40,
                chargingStatus: 'IDLE',
                active: true,
            })
        ).toMatchObject({
            id: 'v1',
            name: 'Ioniq 5',
            connectorTypes: ['CCS2'],
            minKW: 11,
            batteryCapacity: 58,
            batteryPercent: 40,
            chargingStatus: 'IDLE',
            isActive: true,
        });
    });

    it('takes a capacity of nothing for one that is not known', () => {
        expect(toUserCar({ id: 'v1', batteryCapacity: 0 })?.batteryCapacity).toBeNull();
    });

    it('skips anything without an id', () => {
        expect(toUserCar({ name: 'Ioniq 5' })).toBeNull();
        expect(toUserCar(null)).toBeNull();
    });
});

describe('batteryLevel', () => {
    const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

    // Nobody tells the app when the car has been driven, so an old number is only that.
    it('says how old the number is', () => {
        expect(batteryLevel({ batteryPercent: 62.6, lastBatteryUpdatedAt: ago(75) })).toBe(
            '63%, 3 days ago'
        );
        expect(batteryLevel({ batteryPercent: 0, lastBatteryUpdatedAt: ago(2.5) })).toBe(
            '0%, 2 hours ago'
        );
    });

    it('is only the number when nobody knows how old it is', () => {
        expect(batteryLevel({ batteryPercent: 63, lastBatteryUpdatedAt: null })).toBe('63%');
        expect(batteryLevel({ batteryPercent: 63 })).toBe('63%');
    });

    it('is nothing when nobody knows it', () => {
        expect(batteryLevel({ batteryPercent: null, lastBatteryUpdatedAt: ago(1) })).toBeNull();
        expect(batteryLevel({})).toBeNull();
    });
});

describe('isBatteryRecent', () => {
    const from = (hours: number) => ({
        lastBatteryUpdatedAt: new Date(Date.now() - hours * 3_600_000).toISOString(),
    });

    it('is so for three hours', () => {
        expect(isBatteryRecent(from(0))).toBe(true);
        expect(isBatteryRecent(from(2.9))).toBe(true);
        expect(isBatteryRecent(from(3.1))).toBe(false);
        expect(isBatteryRecent({})).toBe(true);
    });
});

describe('isCarCharging', () => {
    it('is true only while the car is charging', () => {
        expect(isCarCharging({ chargingStatus: 'CHARGING' })).toBe(true);
        expect(isCarCharging({ chargingStatus: ' charging ' })).toBe(true);
        expect(isCarCharging({ chargingStatus: 'IDLE' })).toBe(false);
        expect(isCarCharging({})).toBe(false);
    });
});

describe('carFits', () => {
    const car = (connectorTypes: UserCar['connectorTypes']) =>
        ({ id: 'v1', name: 'Car', minKW: 0, connectorTypes }) as UserCar;

    it('compares the plugs the car has with the ones the station has', () => {
        expect(carFits(car(['CCS2']), [connector('CCS2'), connector('Type2')])).toBe(true);
        expect(carFits(car(['CHAdeMO']), [connector('CCS2')])).toBe(false);
    });

    it('does not rule out a car whose plugs are unknown', () => {
        expect(carFits(car([]), [connector('CCS2')])).toBe(true);
    });
});

describe('pickActiveCarId', () => {
    const cars = ['a', 'b', 'c'].map(
        (id) => ({ id, name: id, minKW: 0, connectorTypes: [] }) as UserCar
    );

    it("follows the server, then this browser's last choice, then the first car", () => {
        const marked = cars.map((car) => ({ ...car, isActive: car.id === 'c' }));
        expect(pickActiveCarId(marked, 'b')).toBe('c');
        expect(pickActiveCarId(cars, 'b')).toBe('b');
        expect(pickActiveCarId(cars, 'gone')).toBe('a');
        expect(pickActiveCarId([], 'b')).toBeNull();
    });
});
