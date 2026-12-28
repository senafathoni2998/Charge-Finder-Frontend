import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import i18n from '../../i18n';
import {
    statusLabel,
    formatCurrency,
    haversineKm,
    boundsFromStations,
    filterStations,
    formatDistance,
    stationPorts,
} from '../distance';
import type { ConnectorType, Station } from '../../models/model';
import type { StationFilters } from '../../pages/MainPage/types';

// Intl separates a currency symbol from its digits with a NON-BREAKING space
// (U+00A0), which is correct and deliberate — it stops "Rp" wrapping away from
// its number. Comparisons normalise it so the assertions stay readable.
const norm = (value: string) => value.replace(/\u00a0/g, ' ');

const withLanguage = async (lng: string, run: () => void) => {
    const previous = i18n.language;
    await i18n.changeLanguage(lng);
    try {
        run();
    } finally {
        await i18n.changeLanguage(previous);
    }
};

describe('distance utils', () => {

    // These used to assert hardcoded English. common.json has carried the
    // Indonesian strings all along, and StationFormCard already used them — the
    // station detail page was the one place still shipping English regardless of
    // the user's language.
    describe('statusLabel', () => {
        it('translates each status for the active locale', async () => {
            await withLanguage('en', () => {
                expect(statusLabel('AVAILABLE')).toBe('Available');
                expect(statusLabel('BUSY')).toBe('Busy');
                expect(statusLabel('OFFLINE' as any)).toBe('Offline');
            });

            await withLanguage('id', () => {
                expect(statusLabel('AVAILABLE')).toBe('Tersedia');
                expect(statusLabel('BUSY')).toBe('Sibuk');
                expect(statusLabel('OFFLINE' as any)).toBe('Nonaktif');
            });
        });

        it('falls back to offline for an unknown status', async () => {
            await withLanguage('en', () => {
                expect(statusLabel(undefined as any)).toBe('Offline');
            });
        });
    });

    describe('formatCurrency', () => {
        it('should handle undefined/null value', () => {
             expect(formatCurrency('USD')).toBe('—');
             expect(formatCurrency('USD', undefined)).toBe('—');
        });

        it('should format zero correctly', async () => {
            await withLanguage('en', () => {
                expect(formatCurrency('USD', 0)).toBe('$0.00');
            });
        });

        // The whole app prices in IDR, and every amount rendered as "IDR 2,700"
        // instead of "Rp 2.700" — wrong symbol, wrong separator — for the primary
        // market, because the formatter was pinned to en-US.
        it('formats rupiah the way Indonesians write it', async () => {
            await withLanguage('id', () => {
                expect(norm(formatCurrency('IDR', 2700))).toBe('Rp 2.700');
                expect(norm(formatCurrency('IDR', 76950))).toBe('Rp 76.950');
            });
        });

        // The usual public rate. As "Rp 2.467" it did not come to the total next to it.
        it('keeps the fraction of a rate that has one', async () => {
            await withLanguage('id', () => {
                expect(norm(formatCurrency('IDR', 2466.78))).toBe('Rp 2.466,78');
            });
        });

        it('drops the fractional part for a zero-decimal currency', async () => {
            await withLanguage('id', () => {
                // Rp 2.700 is 2,700 whole rupiah — there are no sen in practice,
                // and "Rp 2.700,00" reads as a mistake.
                expect(formatCurrency('IDR', 2700)).not.toContain(',00');
            });
        });

        it('still formats a decimal currency with its decimals', async () => {
            await withLanguage('en', () => {
                expect(formatCurrency('USD', 1234.56)).toBe('$1,234.56');
            });
        });

        it('survives an unknown currency code instead of throwing', async () => {
            await withLanguage('en', () => {
                expect(formatCurrency('NOTACODE', 10)).toContain('10');
            });
        });
    });

    describe('haversineKm', () => {
        it('should calculate distance between two points', () => {
            // New York (40.7128, -74.0060) to London (51.5074, -0.1278) -> approx 5570 km
            const ny = { lat: 40.7128, lng: -74.0060 };
            const london = { lat: 51.5074, lng: -0.1278 };
            
            const dist = haversineKm(ny, london);
            expect(dist).toBeGreaterThan(5560);
            expect(dist).toBeLessThan(5580);
        });

        it('should return 0 for same location', () => {
            const point = { lat: 10, lng: 10 };
            expect(haversineKm(point, point)).toBe(0);
        });
    });

    describe('boundsFromStations', () => {
        it('should return default bounds for empty stations', () => {
            const bounds = boundsFromStations([]);
            expect(bounds).toEqual(expect.objectContaining({
                minLat: expect.any(Number),
                maxLat: expect.any(Number),
                minLng: expect.any(Number),
                maxLng: expect.any(Number),
                latSpan: 0.35,
                lngSpan: 0.45,
            }));
        });

        it('should calculate bounds correctly for stations', () => {
            const stations = [
                { lat: 10, lng: 10 },
                { lat: 20, lng: 20 },
            ];
            const bounds = boundsFromStations(stations);
            expect(bounds.minLat).toBe(10);
            expect(bounds.maxLat).toBe(20);
            expect(bounds.minLng).toBe(10);
            expect(bounds.maxLng).toBe(20);
            // Spans
            expect(bounds.latSpan).toBe(10);
            expect(bounds.lngSpan).toBe(10);
        });
        
        it('should handle single station (min span)', () => {
             const stations = [{ lat: 10, lng: 10 }];
             const bounds = boundsFromStations(stations);
             expect(bounds.minLat).toBe(10);
             expect(bounds.maxLat).toBe(10);
             expect(bounds.latSpan).toBe(0.00001); // min span
        });

        it('should filter out invalid coordinates', () => {
             const stations = [
                { lat: 10, lng: 10 },
                { lat: 'invalid', lng: 20 },
                { lat: 20, lng: undefined },
            ] as any[];
            const bounds = boundsFromStations(stations);
            expect(bounds.minLat).toBe(10);
            expect(bounds.maxLat).toBe(10);
        });
    });

    describe('filterStations', () => {
        const plugs = (type: ConnectorType, powerKW: number) => [
            { type, powerKW, ports: 2, availablePorts: 1 },
        ];
        const base = {
            photos: [],
            pricing: { currency: 'IDR', perKwh: 2500 },
            amenities: [],
            lastUpdatedISO: '2026-12-01T00:00:00Z',
        };
        const stations: Station[] = [
            {
                ...base,
                id: '1', name: 'Station A', address: '123 Main St',
                status: 'AVAILABLE', lat: 10, lng: 10,
                connectors: plugs('Type2', 22),
                isChargingHere: false
            },
            {
                ...base,
                id: '2', name: 'Station B', address: '456 Elm St',
                status: 'BUSY', lat: 10.01, lng: 10.01,
                connectors: plugs('CCS2', 50),
                isChargingHere: true
            },
            {
                ...base,
                id: '3', name: 'Far Station', address: 'Nowhere',
                status: 'AVAILABLE', lat: 11, lng: 11, // Far away
                connectors: plugs('Type2', 7),
                isChargingHere: false
            }
        ];
        const all: StationFilters = {
            q: '', status: '', connectorSet: new Set(), minKW: 0, radiusKm: 1000,
        };
        const userCenter = { lat: 10, lng: 10 };
        
        it('should filter by query (name/address)', () => {
            // Create test stations without isChargingHere to test query filtering in isolation
            const testStations = stations.map(s => ({ ...s, isChargingHere: false }));
            const filters = { ...all, q: 'main' };
            const result = filterStations(testStations, filters, userCenter);
            expect(result).toHaveLength(1);
            expect(result[0].name).toBe('Station A');
        });

        it('should filter by status', () => {
            const filters: StationFilters = { ...all, status: 'BUSY' };
            const result = filterStations(stations, filters, userCenter);
            expect(result).toHaveLength(1);
            expect(result[0].name).toBe('Station B');
        });

        it('should filter by connector type', () => {
            const filters: StationFilters = { ...all, connectorSet: new Set(['CCS2']) };
            const result = filterStations(stations, filters, userCenter);
             expect(result).toHaveLength(1);
            expect(result[0].name).toBe('Station B');
        });

        it('should filter by minKW', () => {
            const filters = { ...all, minKW: 40 };
            const result = filterStations(stations, filters, userCenter);
            expect(result).toHaveLength(1);
            expect(result[0].name).toBe('Station B');
        });

        it('should filter by radius/distance', () => {
            const filters = { ...all, radiusKm: 5 }; // ~10km to 10.01,10.01 is about 1.5km
            
            // Calc specific distance to be sure
            // A is at 0km. B is close. Far is far.
            const result = filterStations(stations, filters, userCenter);
            expect(result.find(s => s.name === 'Station A')).toBeDefined();
            expect(result.find(s => s.name === 'Station B')).toBeDefined();
            expect(result.find(s => s.name === 'Far Station')).toBeUndefined();
        });

        it('should sort charging stations first', () => {
             const result = filterStations(stations, all, userCenter);
             
             // Station B is charging here, likely should be first if logic puts charging first
             // Code: Number(Boolean(b.isChargingHere)) - Number(Boolean(a.isChargingHere));
             // So if B is true (1) and A is false (0), 1-0 = 1 (positive).
             // Sort ascending? logic: .sort((a,b)) -> return >0 means b comes before a? 
             // MDN: if > 0, sort b before a. So yes, charging stations first.

             expect(result[0].name).toBe('Station B');
             expect(result[1].name).toBe('Station A'); // A is closer
             expect(result[2].name).toBe('Far Station');
        });

        // Nobody tells us which ports of a real station are taken.
        it('puts a closed real station behind the ones that may be free', () => {
            const real = { ...stations[0], source: { id: 1 }, isChargingHere: false };
            const result = filterStations(
                [
                    { ...real, id: 'closed', status: 'OFFLINE' },
                    { ...real, id: 'open', status: 'UNKNOWN', lat: 10.1 },
                ],
                all,
                userCenter
            );
            expect(result.map((s) => s.id)).toEqual(['open', 'closed']);
        });
    });

    describe('formatDistance', () => {
        it('uses metres below one kilometre', async () => {
            await withLanguage('id', () => {
                expect(formatDistance(0.352)).toBe('350 m');
                // "0 m" reads as broken when you are standing next to the charger.
                expect(formatDistance(0.002)).toBe('10 m');
                expect(formatDistance(0.994)).toBe('990 m');
                expect(formatDistance(0.996)).toBe('1,0 km');
            });
        });

        it('writes decimals the way the active language does', async () => {
            await withLanguage('id', () => expect(formatDistance(3.46)).toBe('3,5 km'));
            await withLanguage('en', () => expect(formatDistance(3.46)).toBe('3.5 km'));
        });

        it('drops the decimal once it stops helping', async () => {
            await withLanguage('id', () => {
                expect(formatDistance(46.4)).toBe('46 km');
                expect(formatDistance(1234)).toBe('1.234 km');
            });
        });

        it('returns null when the distance is not known', () => {
            expect(formatDistance(null)).toBeNull();
            expect(formatDistance(undefined)).toBeNull();
            expect(formatDistance(Number.NaN)).toBeNull();
        });
    });

    describe('stationPorts', () => {
        it('adds up free and total ports across connectors', () => {
            expect(
                stationPorts([
                    { ports: 4, availablePorts: 2 },
                    { ports: 6, availablePorts: 5 },
                ])
            ).toEqual({ free: 7, total: 10 });
        });

        it('never reports more free ports than the connector has', () => {
            expect(
                stationPorts([{ ports: 2, availablePorts: 9 }])
            ).toEqual({ free: 2, total: 2 });
        });

        it('survives missing numbers', () => {
            expect(stationPorts([{} as any])).toEqual({
                free: 0,
                total: 0,
            });
        });
    });

    describe('filterStations: what the person asked for', () => {
        const CENTRAL = {
            id: 'central',
            name: 'Central Plaza Fast Charge',
            address: 'Jl. MH Thamrin, Jakarta',
            lat: -6.2009,
            lng: 106.8167,
            status: 'AVAILABLE',
            connectors: [
                { type: 'CCS2', powerKW: 100, ports: 4, availablePorts: 2 },
                { type: 'Type2', powerKW: 22, ports: 6, availablePorts: 5 },
            ],
        } as any;
        const filters = (patch: object = {}) => ({
            q: '',
            status: '' as const,
            connectorSet: new Set<any>(),
            minKW: 0,
            radiusKm: 20,
            ...patch,
        });
        const JAKARTA = { lat: -6.2, lng: 106.8167 };
        const BEKASI = { lat: -6.2383, lng: 106.9756 };

        // Type and power were checked independently, so "Type2, at least 50 kW"
        // matched a site whose Type2 is 22 kW because its CCS2 is 100 kW.
        it('checks connector type and power on the same connector', () => {
            const result = filterStations(
                [CENTRAL],
                filters({ connectorSet: new Set(['Type2']), minKW: 50 }),
                JAKARTA
            );
            expect(result).toHaveLength(0);

            expect(
                filterStations(
                    [CENTRAL],
                    filters({ connectorSet: new Set(['CCS2']), minKW: 50 }),
                    JAKARTA
                )
            ).toHaveLength(1);
        });

        it('ignores stray spaces around the search text', () => {
            expect(
                filterStations([CENTRAL], filters({ q: '  central plaza ' }), JAKARTA)
            ).toHaveLength(1);
        });

        // Panning the map changed every distance on screen, because the map centre
        // was used both to decide what to load and to measure how far away it is.
        it('measures distance from the person, not from the centre of the map', () => {
            const [station] = filterStations([CENTRAL], filters(), JAKARTA, BEKASI);
            expect(station.distanceKm).toBeGreaterThan(17);
            expect(station.distanceKm).toBeLessThan(19);
        });

        it('says the distance is unknown instead of inventing one', () => {
            const [station] = filterStations([CENTRAL], filters(), JAKARTA, null);
            expect(station.distanceKm).toBeNull();
        });

        it('still limits results to the search area around the map centre', () => {
            const SURABAYA = { lat: -7.2575, lng: 112.7521 };
            expect(filterStations([CENTRAL], filters(), SURABAYA, JAKARTA)).toHaveLength(0);
        });
    });
});
