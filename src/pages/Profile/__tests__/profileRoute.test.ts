import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import store from '../../../app/store';
import { login, logout } from '../../../features/auth/authSlice';

const turnOffPush = vi.hoisted(() => vi.fn());
vi.mock('../../../utils/push', () => ({ turnOffPush }));

import { profileAction, profileLoader } from '../profileRoute';

const BASE = 'https://api.test.com';
const load = () => profileLoader({ request: new Request('http://localhost/profile') });
const reply = (status: number, body: unknown) =>
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify(body), { status }));

// Profile edits and password changes are forms of their own (see profileRequests.ts),
// so the action only signs out.
describe('profileRoute', () => {
    beforeEach(() => {
        vi.stubEnv('VITE_APP_BACKEND_URL', BASE);
        vi.stubGlobal('fetch', vi.fn());
        window.localStorage.clear();
        window.localStorage.setItem('cf_auth_token', 'token');
        store.dispatch(
            login({ userId: 'u1', name: 'Old', email: 'a@b.test', region: 'Old', role: 'user' })
        );
    });
    afterEach(() => {
        store.dispatch(logout());
        vi.unstubAllEnvs();
        vi.unstubAllGlobals();
    });

    describe('profileLoader', () => {
        it('brings the app up to date with the account', async () => {
            reply(200, { user: { name: ' Sari ', region: '', role: 'admin', image: 'a.jpg' } });
            expect((await load()).user?.image).toBe('a.jpg');
            expect(fetch).toHaveBeenCalledWith(
                `${BASE}/profile`,
                expect.objectContaining({ credentials: 'include' })
            );
            expect(store.getState().auth).toMatchObject({
                isAuthenticated: true,
                name: 'Sari',
                region: null,
                role: 'admin',
            });
            expect(window.localStorage.getItem('cf_profile_name')).toBe('Sari');
        });

        // It was changed on another device.
        it('takes over another address, and keeps it when the server says none', async () => {
            reply(200, { user: { name: 'Sari', email: 'new@b.test' } });
            await load();
            expect(store.getState().auth.email).toBe('new@b.test');
            expect(window.localStorage.getItem('cf_auth_email')).toBe('new@b.test');
            reply(200, { user: { name: 'Sari' } });
            await load();
            expect(store.getState().auth.email).toBe('new@b.test');
        });

        it('asks nothing without a session', async () => {
            window.localStorage.clear();
            expect(await load()).toEqual({ user: null });
            expect(fetch).not.toHaveBeenCalled();
        });

        it('keeps what it knows when the server cannot be reached', async () => {
            vi.mocked(fetch).mockRejectedValue(new TypeError('Failed to fetch'));
            expect(await load()).toEqual({ user: null });
            expect(store.getState().auth).toMatchObject({ isAuthenticated: true, name: 'Old' });
        });

        // The page would open first, with what the browser remembers of the account.
        it('knows that the session has ended before the page opens', async () => {
            vi.mocked(fetch)
                .mockResolvedValueOnce(new Response('{}', { status: 401 }))
                .mockResolvedValueOnce(new Response('{"isLoggedIn":false,"user":null}'));
            expect(await load()).toEqual({ user: null });
            expect(store.getState().auth.isAuthenticated).toBe(false);
        });
    });

    describe('profileAction', () => {
        const act = (intent: string) => {
            const body = new FormData();
            body.append('intent', intent);
            return profileAction({
                request: new Request('http://localhost/profile', { method: 'POST', body }),
            });
        };

        it('signs out here and on the server', async () => {
            reply(200, {});
            const result = (await act('logout')) as Response;
            expect(fetch).toHaveBeenCalledWith(
                `${BASE}/auth/logout`,
                expect.objectContaining({ method: 'POST' })
            );
            expect(store.getState().auth.isAuthenticated).toBe(false);
            expect(result.headers.get('Location')).toBe('/');
        });

        // While the server still knows who this is.
        it('ends the notifications on this device first', async () => {
            vi.mocked(fetch).mockResolvedValue(new Response('{}'));
            turnOffPush.mockImplementation(async () => expect(fetch).not.toHaveBeenCalled());
            await act('logout');
            expect(turnOffPush).toHaveBeenCalledTimes(1);
        });

        it('signs out here even when the server cannot be reached', async () => {
            vi.mocked(fetch).mockRejectedValue(new TypeError('Failed to fetch'));
            await act('logout');
            expect(store.getState().auth.isAuthenticated).toBe(false);
        });

        it('does nothing it does not know', async () => {
            expect(await act('unknown')).toEqual({ error: 'Unknown action.' });
            expect(store.getState().auth.isAuthenticated).toBe(true);
        });
    });
});
