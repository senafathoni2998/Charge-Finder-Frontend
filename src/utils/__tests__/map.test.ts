import { describe, it, expect } from 'vitest';
import { CHARGING_COLOR, markerColor, REAL_COLOR, statusColor } from '../map';

describe('map utils', () => {
    describe('statusColor', () => {
        it('should return CHARGING_COLOR if isChargingHere is true', () => {
            expect(statusColor('AVAILABLE', true)).toBe(CHARGING_COLOR);
            expect(statusColor('BUSY', true)).toBe(CHARGING_COLOR);
            expect(statusColor('OFFLINE', true)).toBe(CHARGING_COLOR);
        });

        it('should return correct color for AVAILABLE', () => {
            expect(statusColor('AVAILABLE')).toBe('rgba(0,229,255,0.95)');
        });

        it('should return correct color for BUSY', () => {
            expect(statusColor('BUSY')).toBe('rgba(255,193,7,0.95)');
        });

        it('should return correct color for OFFLINE/Others', () => {
            expect(statusColor('OFFLINE')).toBe('rgba(244,67,54,0.95)');
            expect(statusColor('UNKNOWN' as any)).toBe('rgba(244,67,54,0.95)');
        });
    });

    describe('markerColor', () => {
        const real = { source: { id: 1 }, status: 'UNKNOWN' as const };

        // Cyan says "available", and nobody knows that of a real station.
        it('has a colour of its own for a real station', () => {
            expect(markerColor(real)).toBe(REAL_COLOR);
            expect(Object.values(['AVAILABLE', 'BUSY', 'OFFLINE'] as const).map((s) => statusColor(s))).not.toContain(REAL_COLOR);
        });

        it.each([
            ['reported as not working', { reportedBroken: true }],
            ['with a poor score', { trustScore: 20 }],
        ])('warns of a real station %s', (_, bad) => {
            expect(markerColor({ ...real, ...bad })).toBe(statusColor('BUSY'));
        });

        it('shows a closed one as closed, also when it is reported', () => {
            expect(markerColor({ ...real, status: 'OFFLINE', reportedBroken: true })).toBe(statusColor('OFFLINE'));
        });

        it('leaves samples the way they are', () => {
            expect(markerColor({ status: 'BUSY', trustScore: 20 })).toBe(statusColor('BUSY'));
            expect(markerColor({ status: 'AVAILABLE', reportedBroken: true })).toBe(statusColor('AVAILABLE'));
            expect(markerColor({ status: 'BUSY', isChargingHere: true })).toBe(CHARGING_COLOR);
        });
    });
});
