import { describe, expect, it } from 'vitest';
import { parseCoords, pointLabel, shortPlace } from '../places';

describe('shortPlace', () => {
    it('keeps the two parts that say where it is', () => {
        expect(shortPlace('Kota Bandung, Jawa Barat, Jawa, Indonesia')).toBe('Kota Bandung, Jawa Barat');
        expect(
            shortPlace('Jalan Medan Merdeka Barat, RW 02, Gambir, Jakarta Pusat, 10110, Indonesia'),
        ).toBe('Jalan Medan Merdeka Barat, Gambir');
        expect(shortPlace('12, Jalan Braga, Kota Bandung')).toBe('Jalan Braga, Kota Bandung');
    });

    it('leaves a name of its own alone', () => {
        expect(shortPlace('Rumah')).toBe('Rumah');
        expect(shortPlace('77')).toBe('77');
    });
});

describe('pointLabel', () => {
    it('says the coordinates of a point without a name', () => {
        expect(pointLabel({ lat: -6.917464, lng: 107.619123 })).toBe('-6.9175, 107.6191');
        expect(pointLabel({ lat: 0, lng: 0, label: ' ' })).toBe('0.0000, 0.0000');
        expect(pointLabel({ lat: 0, lng: 0, label: 'Rumah' })).toBe('Rumah');
    });
});

describe('parseCoords', () => {
    it('reads a point the way maps apps copy it', () => {
        const bandung = { lat: -6.9175, lng: 107.6191 };
        expect(parseCoords('-6.9175, 107.6191')).toEqual(bandung);
        expect(parseCoords(' (-6.9175,107.6191) ')).toEqual(bandung);
        expect(parseCoords('-6.9175 107.6191')).toEqual(bandung);
    });

    it('does not take anything else for one', () => {
        expect(parseCoords('Jalan Braga 12, 40111')).toBeNull();
        expect(parseCoords('-6.9175')).toBeNull();
        expect(parseCoords('95.1, 107.6')).toBeNull();
        expect(parseCoords('-6.9, 190.2')).toBeNull();
    });
});
