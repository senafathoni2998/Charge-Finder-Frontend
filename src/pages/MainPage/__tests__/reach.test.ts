import { describe, expect, it } from 'vitest';
import type { ConnectorType, Station } from '../../../models/model';
import { estimateRangeKm, findReachable } from '../reach';

const HERE = { lat: -6.2, lng: 106.8 };
const KM_PER_DEGREE = 111.195;

const plug = (type: ConnectorType, availablePorts: number, ports = 2) => ({
    type,
    powerKW: 50,
    ports,
    availablePorts,
});

/** A station this many km to the north, in a straight line. */
const at = (id: string, km: number, patch: Partial<Station> = {}) =>
    ({
        id,
        name: id,
        address: 'Jl. Uji',
        status: 'AVAILABLE',
        lat: HERE.lat + km / KM_PER_DEGREE,
        lng: HERE.lng,
        connectors: [plug('CCS2', 1)],
        trustScore: null,
        trustSampleCount: 0,
        ...patch,
    }) as Station;

const find = (
    stations: Station[],
    { rangeKm = 40, plugs = ['CCS2'] }: { rangeKm?: number | null; plugs?: ConnectorType[] } = {},
) => {
    const { nearest, proven, others, beyond, count } = findReachable(stations, {
        from: HERE,
        rangeKm,
        plugs,
    });
    return {
        nearest: nearest?.station.id ?? null,
        proven: proven?.station.id ?? null,
        others: others.map(({ station }) => station.id),
        beyond: beyond?.station.id ?? null,
        count,
    };
};

describe('how far a car still gets', () => {
    it('follows from what is in the battery', () => {
        // 7.2 kWh at 18 kWh per 100 km.
        expect(estimateRangeKm({ batteryPercent: 12, batteryCapacity: 60 })).toBeCloseTo(40);
        expect(estimateRangeKm({ batteryPercent: 0, batteryCapacity: 60 })).toBe(0);
    });

    it.each([
        [{ batteryPercent: null, batteryCapacity: 60 }],
        [{ batteryPercent: 12, batteryCapacity: null }],
        [{}],
        [null],
    ])('is not known for %j', (car) => {
        expect(estimateRangeKm(car)).toBeNull();
    });
});

describe('the stations within reach', () => {
    it('are led by the closest one, and the closest one that drivers report as working', () => {
        const stations = [
            at('works, further', 20, { trustScore: 95 }),
            at('nobody knows', 5),
            at('works', 12, { trustScore: 70 }),
        ];
        expect(find(stations)).toEqual({
            nearest: 'nobody knows',
            proven: 'works',
            others: ['works, further'],
            beyond: null,
            count: 3,
        });
    });

    it('may have one that is both', () => {
        const stations = [at('works', 5, { trustScore: 90 }), at('other', 9)];
        expect(find(stations)).toMatchObject({ nearest: 'works', proven: 'works', others: ['other'] });
    });

    it('are measured by road, which is longer than the straight line', () => {
        const { nearest, count } = findReachable([at('in', 28), at('out', 30)], {
            from: HERE,
            rangeKm: 40,
            plugs: [],
        });
        expect(nearest?.roadKm).toBeCloseTo(39.2, 1);
        expect(count).toBe(1);
    });

    it('do not include a closed one, one without a plug for this car, or an example', () => {
        const stations = [
            at('closed', 1, { status: 'OFFLINE' }),
            at('other plug', 2, { connectors: [plug('Type2', 2)] }),
            at('Example (Demo · AVAILABLE)', 3),
            at('fits', 9),
        ];
        expect(find(stations)).toMatchObject({ nearest: 'fits', count: 1 });
        // Without a car, or without listed plugs, no plug is ruled out.
        expect(find(stations, { plugs: [] })).toMatchObject({ nearest: 'other plug', count: 2 });
    });

    it('come with the ports for this car only', () => {
        const mixed = at('mixed', 3, { connectors: [plug('CCS2', 0), plug('Type2', 2)] });
        expect(find([mixed])).toMatchObject({ nearest: null, others: ['mixed'] });
        const { others } = findReachable([mixed], { from: HERE, rangeKm: 40, plugs: ['CCS2'] });
        expect(others[0].station.connectors).toEqual([plug('CCS2', 0)]);
        expect(others[0].free).toBe(false);
    });

    it('do not send anybody to a full one or one that drivers report as broken', () => {
        const stations = [
            at('broken', 1, { trustScore: 39 }),
            at('full', 2, { connectors: [plug('CCS2', 0)] }),
            at('busy', 3, { status: 'BUSY' }),
            at('good enough', 9, { trustScore: 40 }),
            at('second', 10),
        ];
        expect(find(stations)).toEqual({
            nearest: 'good enough',
            proven: null,
            // Better a full one than a broken one, but both can be all there is.
            others: ['second', 'full', 'busy'],
            beyond: null,
            count: 5,
        });
        expect(find(stations.slice(0, 2))).toMatchObject({ nearest: null, others: ['full', 'broken'] });
        // Working is not enough when there is no room.
        const popular = at('works, but full', 1, { trustScore: 95, connectors: [plug('CCS2', 0)] });
        expect(find([popular, at('works', 12, { trustScore: 80 })])).toMatchObject({ proven: 'works' });
    });

    it('are all of them while nobody knows how far the car gets', () => {
        expect(find([at('far', 90)], { rangeKm: null })).toMatchObject({ nearest: 'far', count: 1 });
    });

    it('can be none, and then the closest one is still worth knowing', () => {
        const stations = [
            at('full', 31, { connectors: [plug('CCS2', 0)] }),
            at('free', 35),
            at('free, further', 50),
        ];
        expect(find(stations)).toEqual({
            nearest: null,
            proven: null,
            others: [],
            beyond: 'free',
            count: 0,
        });
        expect(find(stations.slice(0, 1))).toMatchObject({ beyond: 'full' });
        expect(find([])).toMatchObject({ beyond: null, count: 0 });
    });
});
