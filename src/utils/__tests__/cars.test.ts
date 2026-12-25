import { describe, expect, it } from 'vitest';
import type { UserCar } from '../../features/auth/authSlice';
import type { Connector } from '../../models/model';
import { carFits, isCarCharging, pickActiveCarId, toUserCar } from '../cars';

const connector = (type: Connector['type']): Connector => ({
    type,
    powerKW: 50,
    ports: 2,
    availablePorts: 1,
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
