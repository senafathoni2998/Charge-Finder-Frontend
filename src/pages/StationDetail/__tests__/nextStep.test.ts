import { describe, expect, it } from 'vitest';
import type { UserCar } from '../../../features/auth/authSlice';
import type { Station } from '../types';
import { nextStep, type NextStepInput } from '../nextStep';

const car = (over: Partial<UserCar> = {}) =>
    ({ id: 'v1', name: 'Car', minKW: 0, connectorTypes: ['CCS2'], ...over }) as UserCar;

const station = (over: Partial<Station> = {}) =>
    ({
        id: 's1',
        status: 'AVAILABLE',
        connectors: [{ type: 'CCS2', powerKW: 100, ports: 2, availablePorts: 1 }],
        ...over,
    }) as Station;

const step = (over: Partial<NextStepInput> = {}) =>
    nextStep({
        station: station(),
        signedIn: true,
        checking: false,
        charging: false,
        cars: [car()],
        hasTicket: false,
        ...over,
    });

const full = station({
    status: 'BUSY',
    connectors: [{ type: 'CCS2', powerKW: 100, ports: 2, availablePorts: 0 }],
});

describe('nextStep', () => {
    it('walks a driver from signing in to charging', () => {
        expect(step({ signedIn: false, cars: [] })).toBe('login');
        expect(step({ checking: true })).toBe('checking');
        // Without a car the server refuses to start, so ask before the ticket is paid.
        expect(step({ cars: [] })).toBe('addCar');
        expect(step()).toBe('buy');
        expect(step({ hasTicket: true })).toBe('start');
        expect(step({ hasTicket: true, charging: true })).toBe('viewCharging');
    });

    it('asks for the payment before anything else about a ticket', () => {
        expect(step({ hasTicket: true, unpaid: true })).toBe('pay');
        expect(step({ hasTicket: true, unpaid: true, station: full })).toBe('pay');
        const elsewhere = [car({ chargingStatus: 'CHARGING' })];
        expect(step({ hasTicket: true, unpaid: true, cars: elsewhere })).toBe('pay');
        expect(step({ hasTicket: true, unpaid: true, station: station({ status: 'OFFLINE' }) })).toBe('offline');
    });

    // An admin took the station offline mid-session and the driver could neither open
    // nor stop it.
    it('keeps a running session reachable whatever the station says', () => {
        const offline = station({ status: 'OFFLINE' });
        expect(step({ station: offline, hasTicket: true, charging: true })).toBe('viewCharging');
        expect(step({ station: offline, charging: true, checking: true })).toBe('viewCharging');
    });

    it('sends people elsewhere when this station cannot serve them', () => {
        expect(step({ station: station({ status: 'OFFLINE' }) })).toBe('offline');
        expect(step({ station: station({ status: 'OFFLINE' }), signedIn: false })).toBe('offline');
        expect(step({ cars: [car({ connectorTypes: ['CHAdeMO'] })] })).toBe('noFit');
    });

    it('needs only one car that fits', () => {
        expect(step({ cars: [car({ connectorTypes: ['CHAdeMO'] }), car({ id: 'v2' })] })).toBe('buy');
    });

    it('waits when every port is taken, but still sells a ticket', () => {
        expect(step({ station: full, hasTicket: true })).toBe('wait');
        expect(step({ station: full })).toBe('buy');
    });

    it('says so when a car is already charging at another station', () => {
        expect(step({ cars: [car({ chargingStatus: 'CHARGING' })], hasTicket: true })).toBe(
            'chargingElsewhere'
        );
    });
});
