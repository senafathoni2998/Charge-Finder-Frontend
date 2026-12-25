import { describe, expect, it } from 'vitest';
import { safeNextPath } from '../nextPath';

describe('safeNextPath', () => {
    it.each(['/', '/profile', '/station/s1?book=1#reviews'])('allows %s', (path) => {
        expect(safeNextPath(path)).toBe(path);
    });

    it.each([
        null,
        '',
        'profile',
        'https://evil.example',
        'javascript:void(0)',
        // Browsers read these two as the address of another website.
        '//evil.example',
        '/\\evil.example',
        // Signing in to be asked to sign in.
        '/login?next=/admin',
        '/signup',
    ])('goes to the map instead of %s', (path) => {
        expect(safeNextPath(path)).toBe('/');
    });
});
