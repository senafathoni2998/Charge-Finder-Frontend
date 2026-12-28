import type { UserCar } from '../../../features/auth/authSlice';
import type { Station } from '../types';

export const makeStation = (over: Partial<Station> = {}): Station => ({
    id: 's1',
    name: 'Central Plaza',
    lat: -6.2009,
    lng: 106.8167,
    address: 'Jl. MH Thamrin, Jakarta',
    status: 'AVAILABLE',
    lastUpdatedISO: new Date(Date.now() - 5 * 60_000).toISOString(),
    connectors: [
        { type: 'CCS2', powerKW: 100, ports: 4, availablePorts: 2 },
        { type: 'Type2', powerKW: 22, ports: 6, availablePorts: 5 },
    ],
    photos: [],
    pricing: { currency: 'IDR', perKwh: 2700 },
    amenities: [],
    ...over,
});

export const makeCar = (over: Partial<UserCar> = {}): UserCar => ({
    id: 'v1',
    name: 'Ioniq 5',
    connectorTypes: ['CCS2'],
    minKW: 0,
    batteryCapacity: 60,
    batteryPercent: 40,
    chargingStatus: 'IDLE',
    ...over,
});
