import { describe, it, expect } from 'vitest';
import {
    DEFAULT_RADIUS_KM,
    DEFAULT_SEARCH_STATE,
    isDefaultSearchState,
    parseSearchState,
    serializeSearchState,
} from '../searchState';

const parse = (query: string) => parseSearchState(new URLSearchParams(query));

describe('main page search state', () => {
    describe('parseSearchState', () => {
        it('falls back to defaults for an empty query', () => {
            const state = parse('');
            expect(state).toEqual(DEFAULT_SEARCH_STATE);
        });

        it('reads every filter back out of the URL', () => {
            const state = parse(
                'q=bandung&status=AVAILABLE&connectors=CCS2,CHAdeMO&minKW=50&radiusKm=5&station=abc'
            );

            expect(state.q).toBe('bandung');
            expect(state.status).toBe('AVAILABLE');
            expect([...state.connectorSet].sort()).toEqual(['CCS2', 'CHAdeMO']);
            expect(state.minKW).toBe(50);
            expect(state.radiusKm).toBe(5);
            expect(state.selectedId).toBe('abc');
        });

        // A URL is user-editable and survives being truncated by a chat client, so
        // it must not be able to put the page into a state its own controls cannot
        // express or undo.
        it('discards a status the UI cannot represent', () => {
            expect(parse('status=EXPLODED').status).toBe('');
        });

        it('discards unknown connector types but keeps the valid ones', () => {
            const state = parse('connectors=CCS2,NOTREAL,Type2');
            expect([...state.connectorSet].sort()).toEqual(['CCS2', 'Type2']);
        });

        it('ignores a non-numeric or negative number', () => {
            expect(parse('minKW=abc').minKW).toBe(0);
            expect(parse('minKW=-5').minKW).toBe(0);
            expect(parse('radiusKm=NaN').radiusKm).toBe(DEFAULT_RADIUS_KM);
        });

        it('treats an empty station param as no selection', () => {
            expect(parse('station=').selectedId).toBeNull();
        });
    });

    describe('serializeSearchState', () => {
        // A URL that spells out every default is unreadable and unshareable, and
        // the entire point of moving this state into the URL is that a human can
        // look at it and paste it to someone.
        it('omits everything at its default', () => {
            expect(serializeSearchState(DEFAULT_SEARCH_STATE).toString()).toBe('');
        });

        it('emits only what differs from the default', () => {
            const params = serializeSearchState({
                ...DEFAULT_SEARCH_STATE,
                q: 'bandung',
                minKW: 50,
            });

            expect(params.get('q')).toBe('bandung');
            expect(params.get('minKW')).toBe('50');
            expect(params.has('status')).toBe(false);
            expect(params.has('radiusKm')).toBe(false);
        });

        it('orders connectors so the same selection always yields the same URL', () => {
            const a = serializeSearchState({
                ...DEFAULT_SEARCH_STATE,
                connectorSet: new Set(['CHAdeMO', 'CCS2'] as const),
            });
            const b = serializeSearchState({
                ...DEFAULT_SEARCH_STATE,
                connectorSet: new Set(['CCS2', 'CHAdeMO'] as const),
            });

            expect(a.toString()).toBe(b.toString());
        });

        it('trims a whitespace-only query rather than serialising it', () => {
            const params = serializeSearchState({
                ...DEFAULT_SEARCH_STATE,
                q: '   ',
            });
            expect(params.has('q')).toBe(false);
        });
    });

    it('round-trips a fully populated state', () => {
        const original = {
            q: 'senayan',
            status: 'BUSY' as const,
            connectorSet: new Set(['Type2'] as const),
            minKW: 22,
            radiusKm: 3,
            selectedId: 'station-9',
        };

        const restored = parseSearchState(serializeSearchState(original));

        expect(restored.q).toBe(original.q);
        expect(restored.status).toBe(original.status);
        expect([...restored.connectorSet]).toEqual(['Type2']);
        expect(restored.minKW).toBe(22);
        expect(restored.radiusKm).toBe(3);
        expect(restored.selectedId).toBe('station-9');
    });

    describe('isDefaultSearchState', () => {
        it('is true when only defaults are set', () => {
            expect(isDefaultSearchState(DEFAULT_SEARCH_STATE)).toBe(true);
        });

        it('ignores selection and radius, which are not "filters" the user clears', () => {
            expect(
                isDefaultSearchState({
                    ...DEFAULT_SEARCH_STATE,
                    selectedId: 'abc',
                    radiusKm: 5,
                })
            ).toBe(true);
        });

        it('is false once a real filter is applied', () => {
            expect(
                isDefaultSearchState({ ...DEFAULT_SEARCH_STATE, minKW: 50 })
            ).toBe(false);
        });
    });
});
