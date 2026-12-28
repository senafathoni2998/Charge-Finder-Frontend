import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const source = readFileSync('public/sw.js', 'utf8');
const ORIGIN = 'https://app.test';

/** Like the browser's: the oldest entry comes first, and storing one again makes it new. */
class FakeCache {
    entries = new Map<string, Response>();
    private url = (request: Request | string) =>
        new URL(typeof request === 'string' ? request : request.url, ORIGIN).href;
    match = async (request: Request | string) => this.entries.get(this.url(request))?.clone();
    keys = async () => [...this.entries.keys()].map((url) => new Request(url));
    delete = async (request: Request | string) => this.entries.delete(this.url(request));
    put = async (request: Request | string, response: Response) => {
        this.entries.delete(this.url(request));
        this.entries.set(this.url(request), response);
    };
    add = (request: Request | string) => this.put(request, new Response('new'));
}

let stores: Map<string, FakeCache>;
let network: (path: string) => Response;
let handlers: Record<string, (event: unknown) => void>;
type Page = { url: string; visibilityState: string; focus: () => void };
let pages: Page[];
const openWindow = vi.fn();
const showNotification = vi.fn();

const open = async (name: string) => {
    if (!stores.has(name)) stores.set(name, new FakeCache());
    return stores.get(name)!;
};

const start = () => {
    handlers = {};
    const self = {
        location: { origin: ORIGIN },
        clients: { claim: vi.fn(), openWindow, matchAll: async () => pages },
        registration: { showNotification },
        skipWaiting: vi.fn(),
        addEventListener: (type: string, handler: (event: unknown) => void) => {
            handlers[type] = handler;
        },
    };
    const caches = {
        open,
        keys: async () => [...stores.keys()],
        delete: async (name: string) => stores.delete(name),
    };
    const fetch = async (request: Request | string) =>
        network(new URL(typeof request === 'string' ? request : request.url).pathname);
    // A relative address means something in a browser, not in Node.
    const RequestHere = class extends Request {
        constructor(url: string, init?: RequestInit) {
            super(new URL(url, ORIGIN), init);
        }
    };
    new Function('self', 'caches', 'fetch', 'Request', source)(self, caches, fetch, RequestHere);
};

const lifecycle = async (type: 'install' | 'activate') => {
    let done: Promise<unknown> = Promise.resolve();
    handlers[type]({ waitUntil: (work: Promise<unknown>) => (done = work) });
    await done;
};

const load = async (path: string) => {
    let answer: Promise<Response> | undefined;
    handlers.fetch({
        request: new Request(ORIGIN + path),
        respondWith: (response: Promise<Response>) => (answer = response),
    });
    const response = await answer!;
    await new Promise((resolve) => setTimeout(resolve));
    return response;
};

const say = async (data: unknown) => {
    let done: Promise<unknown> = Promise.resolve();
    handlers.message?.({ data, waitUntil: (work: Promise<unknown>) => (done = work) });
    await done;
};

const script = (text = 'code') =>
    new Response(text, { headers: { 'content-type': 'text/javascript' } });
const page = () => new Response('<html>', { headers: { 'content-type': 'text/html' } });
const assets = () => [...stores].find(([name]) => name.startsWith('cf-assets-'))![1];

describe('the service worker', () => {
    beforeEach(() => {
        stores = new Map();
        network = () => script();
        pages = [];
        vi.clearAllMocks();
        start();
    });

    // A browser installs it again only when the file is a different one.
    it('has a place for the version of the build', () => {
        expect(source.match(/__BUILD__/g)).toHaveLength(1);
    });

    // The host answers with the start page for a file of an older version. Kept as if it
    // were the script, the app stayed broken for that person.
    it('does not take a page for a script', async () => {
        network = page;
        await load('/assets/Profile-old.js');
        expect(assets().entries.size).toBe(0);

        network = () => script('found again');
        expect(await (await load('/assets/Profile-old.js')).text()).toBe('found again');
        expect(assets().entries.size).toBe(1);
    });

    it('does not keep the files of every version there has ever been', async () => {
        await load('/app-logo.svg');
        for (let i = 0; i < 230; i += 1) {
            await load(`/assets/page-${i}.js`);
            if (i % 50 === 0) await load('/app-logo.svg');
        }
        const kept = [...assets().entries.keys()].map((url) => new URL(url).pathname);
        expect(kept).toHaveLength(200);
        expect(kept).toContain('/assets/page-229.js');
        expect(kept).toContain('/app-logo.svg');
        expect(kept).not.toContain('/assets/page-0.js');
    });

    // The app took it for what the server says now: ports that were free yesterday.
    it('says how old a list of stations is that it has kept', async () => {
        const list = '/api/stations?lat=-6.2&lng=106.8&radiusKm=25';
        network = () => Response.json({ stations: [{ id: 's1' }] });
        expect(await (await load(list)).json()).toEqual({ stations: [{ id: 's1' }] });

        const kept = Date.now();
        network = () => {
            throw new TypeError('Failed to fetch');
        };
        const { savedAt, ...rest } = await (await load(list)).json();
        expect(rest).toEqual({ stations: [{ id: 's1' }] });
        expect(kept - savedAt).toBeLessThan(1000);
        expect((await load('/api/stations?lat=1&lng=2&radiusKm=25')).status).toBe(503);
    });

    // They were loaded before the worker was there. Whoever came once and then lost the
    // connection got an empty page.
    it('keeps the files of the first visit too', async () => {
        const asked: string[] = [];
        network = (path) => {
            asked.push(path);
            return script();
        };
        await load('/assets/map.js');
        await say({ type: 'KEEP', files: [`${ORIGIN}/assets/index.js`, `${ORIGIN}/assets/map.js`] });

        const kept = [...assets().entries.keys()].map((url) => new URL(url).pathname);
        expect(kept.sort()).toEqual(['/assets/index.js', '/assets/map.js']);
        expect(asked).toEqual(['/assets/map.js', '/assets/index.js']);
    });

    // A page from before a release names files that the host no longer has.
    it('does not take a page for a file of the first visit either', async () => {
        network = page;
        await say({ type: 'KEEP', files: [`${ORIGIN}/assets/index-old.js`] });
        expect(assets().entries.size).toBe(0);
    });

    describe('a message from the server', () => {
        const news = {
            title: 'Ada port kosong',
            body: 'CCS2 di Rest Area sekarang kosong.',
            tag: 'port-free-s1',
            url: '/station/s1',
        };
        const push = async (data: unknown) => {
            let done: Promise<unknown> = Promise.resolve();
            const waitUntil = (work: Promise<unknown>) => (done = work);
            handlers.push({ data, waitUntil });
            await done;
        };
        const page = (url: string, visibilityState = 'visible') => ({
            url: ORIGIN + url,
            visibilityState,
            focus: vi.fn(),
        });

        it('is shown, also when no page is open', async () => {
            await push({ json: () => news });
            expect(showNotification).toHaveBeenCalledWith('Ada port kosong', {
                body: news.body,
                tag: 'port-free-s1',
                icon: '/icon-192.png',
                data: { url: '/station/s1' },
            });
        });

        it('is not shown to somebody who is looking at that very page', async () => {
            pages = [page('/station/s1?x=1')];
            await push({ json: () => news });
            expect(showNotification).not.toHaveBeenCalled();

            pages = [page('/station/s1', 'hidden'), page('/')];
            await push({ json: () => news });
            expect(showNotification).toHaveBeenCalledTimes(1);
        });

        // A browser takes the permission away from an app that shows nothing.
        it('shows something, whatever it says', async () => {
            await push(null);
            await push({
                json: () => {
                    throw new SyntaxError('no');
                },
            });
            expect(showNotification.mock.calls.map(([title]) => title)).toEqual([
                'Charge Finder',
                'Charge Finder',
            ]);
        });

        const tap = async (url?: string) => {
            let done: Promise<unknown> = Promise.resolve();
            const notification = { close: vi.fn(), data: url && { url } };
            handlers.notificationclick({
                notification,
                waitUntil: (work: Promise<unknown>) => (done = work),
            });
            await done;
            expect(notification.close).toHaveBeenCalled();
        };

        it('leads to the station', async () => {
            await tap('/station/s1');
            expect(openWindow).toHaveBeenCalledWith(`${ORIGIN}/station/s1`);
            await tap();
            expect(openWindow).toHaveBeenLastCalledWith(`${ORIGIN}/`);
        });

        it('leads to the page of it that is open already', async () => {
            const open = page('/station/s1?order_id=1', 'hidden');
            pages = [page('/'), open];
            await tap('/station/s1');
            expect(open.focus).toHaveBeenCalled();
            expect(openWindow).not.toHaveBeenCalled();
        });
    });

    it('keeps what somebody saved for later when a new version arrives', async () => {
        for (const name of ['cf-tiles-v1', 'cf-stations-v2', 'cf-shell-v1']) {
            await (await open(name)).put('/kept', new Response('kept'));
        }
        await (await open('cf-assets-v1')).put('/assets/Profile-old.js', page());
        await (await open('somebody-elses')).put('/kept', new Response('kept'));

        await lifecycle('install');
        await lifecycle('activate');

        expect([...stores.keys()].sort()).toEqual([
            'cf-shell-v1',
            'cf-stations-v2',
            'cf-tiles-v1',
            'somebody-elses',
        ]);
        const shell = stores.get('cf-shell-v1')!;
        expect(await (await shell.match('/offline.html'))!.text()).toBe('new');
    });
});
