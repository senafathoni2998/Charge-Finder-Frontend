import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (file: string) => readFileSync(file, 'utf8');
const headers: { source: string; headers: { key: string; value: string }[] }[] = JSON.parse(
    read('vercel.json')
).headers;
const everywhere = new Map(
    headers.find(({ source }) => source === '/(.*)')!.headers.map(({ key, value }) => [key, value])
);
const policy = new Map(
    (everywhere.get('Content-Security-Policy') ?? '').split('; ').map((rule): [string, string[]] => {
        const [name, ...sources] = rule.split(' ');
        return [name, sources];
    })
);
/** Whether the policy lets through what is loaded from this address. */
const allows = (rule: string, address: string) => {
    const { protocol, hostname } = new URL(address);
    return policy.get(rule)!.some((source) => {
        const [, scheme, host] = /^(\w+:)\/\/(.+)$/.exec(source) ?? [];
        return (
            scheme === protocol &&
            (host.startsWith('*.') ? hostname.endsWith(host.slice(1)) : host === hostname)
        );
    });
};

describe('the security headers', () => {
    it('are enforced, not only reported', () => {
        expect(everywhere.has('Content-Security-Policy')).toBe(true);
        expect(everywhere.has('Content-Security-Policy-Report-Only')).toBe(false);
    });

    // The service worker fetches the tiles as well, and for that they are a connection.
    it.each(['img-src', 'connect-src'])('let every map tile through (%s)', (rule) => {
        const tiles = [...read('src/components/Map/BaseTiles.tsx').matchAll(/(https:\/\/[^/`"]+)\/[^`"]*\{z\}/g)];
        expect(tiles).toHaveLength(2);
        for (const [, host] of tiles) expect(allows(rule, host.replace('{s}', 'a'))).toBe(true);
    });

    const API = 'https://chargefinderbe.senafathoni.dev';
    it('let the app talk to its own server, also about a charge that is going on', () => {
        expect(allows('connect-src', API)).toBe(true);
        expect(allows('connect-src', API.replace('https', 'wss'))).toBe(true);
        expect(allows('img-src', API)).toBe(true);
    });

    // Whatever gets into a page by mistake has nowhere to send what it finds.
    it.each(['connect-src', 'img-src', 'script-src'])('let nothing else through (%s)', (rule) => {
        expect(allows(rule, 'https://example.com')).toBe(false);
        for (const source of ['https:', 'wss:', 'http:', '*']) {
            expect(policy.get(rule)).not.toContain(source);
        }
    });

    it('do not allow scripts that are written into a page', () => {
        expect(policy.get('script-src')).toEqual(["'self'"]);
    });
});
