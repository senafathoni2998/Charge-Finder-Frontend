import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (file: string) => readFileSync(`public/${file}`, 'utf8');

// The policy in vercel.json only allows scripts that are files of their own. A handler
// inside the page is ignored without a word, and "Try again" did nothing.
describe('the page for when there is no connection', () => {
    const page = new DOMParser().parseFromString(read('offline.html'), 'text/html');

    it('needs no script of its own', () => {
        const handlers = [...page.querySelectorAll('*')].flatMap(({ attributes }) =>
            [...attributes].filter(({ name }) => name.startsWith('on'))
        );
        expect(handlers).toEqual([]);
        expect(page.querySelectorAll('script:not([src])')).toHaveLength(0);
    });

    // An empty address is the one that is open right now.
    it('can be tried again', () => {
        const again = [...page.querySelectorAll('a')].find((link) => link.textContent === 'Try again');
        expect(again?.getAttribute('href')).toBe('');
    });
});
