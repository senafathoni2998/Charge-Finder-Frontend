import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest, whenRefused } from '../../api/client';
import store from '../../app/store';
import { login, logout } from '../../features/auth/authSlice';
import i18n from '../../i18n';
import { checkSession, watchSession } from '../session';

const turnOffPush = vi.hoisted(() => vi.fn());
vi.mock('../push', () => ({ turnOffPush }));

const answer = (status: number, body: unknown) =>
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
const signedIn = (role = 'user', id = 'u1') => ({ isLoggedIn: true, user: { id, role } });
const NOBODY = { isLoggedIn: false, user: null };
const auth = () => store.getState().auth;

/** What a tab that signs somebody in leaves behind for the others. */
const remember = (userId: string, token = `token-${userId}`) => {
    window.localStorage.setItem('cf_auth_token', token);
    window.localStorage.setItem('cf_auth_id', userId);
    window.localStorage.setItem('cf_auth_email', `${userId}@b.test`);
};
const signInAs = (userId: string, token?: string) => {
    remember(userId, token);
    store.dispatch(login({ userId, email: 'a@b.test', name: 'Sari', region: 'Bali', role: 'user' }));
};

/** An answer that is still on its way, and what makes it arrive. */
const slowAnswer = () => {
    let arrive!: (body: unknown) => void;
    vi.mocked(fetch).mockReturnValueOnce(
        new Promise((resolve) => {
            arrive = (body) => resolve(new Response(JSON.stringify(body)));
        })
    );
    return (body: unknown) => arrive(body);
};

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('checking whether somebody is still signed in', () => {
    beforeEach(() => {
        vi.stubEnv('VITE_APP_BACKEND_URL', 'https://api.test');
        vi.stubGlobal('fetch', vi.fn());
        window.localStorage.clear();
        turnOffPush.mockClear();
        signInAs('u1');
    });
    afterEach(() => {
        whenRefused(undefined);
        store.dispatch(logout());
        vi.unstubAllEnvs();
        vi.unstubAllGlobals();
    });

    it('asks the server itself, not the copy that the browser kept', async () => {
        answer(200, signedIn());
        await checkSession();
        expect(fetch).toHaveBeenCalledWith(
            'https://api.test/auth/session',
            expect.objectContaining({ cache: 'no-store', credentials: 'include' })
        );
        expect(auth()).toMatchObject({ isAuthenticated: true, name: 'Sari', notice: null });
    });

    it('signs out here when the session has ended, and says so', async () => {
        await i18n.changeLanguage('id');
        answer(200, NOBODY);
        await checkSession();
        expect(auth()).toMatchObject({
            isAuthenticated: false,
            name: null,
            notice: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
        });
        expect(window.localStorage.getItem('cf_auth_token')).toBeNull();
        expect(window.localStorage.getItem('cf_auth_id')).toBeNull();
    });

    // Whoever uses this browser next went on hearing about their car.
    it('ends the notifications of this browser with the session', async () => {
        answer(200, signedIn());
        await checkSession();
        expect(turnOffPush).not.toHaveBeenCalled();
        answer(200, NOBODY);
        await checkSession();
        expect(turnOffPush).toHaveBeenCalledTimes(1);
    });

    // "Log in again" sent a suspended driver round in circles.
    it('tells a suspended driver what is going on', async () => {
        await i18n.changeLanguage('id');
        answer(200, { ...NOBODY, message: 'This account is suspended.' });
        await checkSession();
        expect(auth().notice).toBe('Akun ini sedang ditangguhkan.');
    });

    // Not knowing is not the same as being signed out.
    it.each([
        ['the server cannot look it up', () => answer(503, { message: 'Authentication check failed.' })],
        ['there is no connection', () => vi.mocked(fetch).mockRejectedValueOnce(new TypeError('Failed to fetch'))],
        ['something else answers', () => answer(200, '<html>Wi-Fi login</html>')],
    ])('changes nothing when %s', async (_why, arrange) => {
        arrange();
        await checkSession();
        expect(auth()).toMatchObject({ isAuthenticated: true, notice: null });
    });

    it('takes over the role that somebody has today', async () => {
        answer(200, signedIn('admin'));
        await checkSession();
        expect(auth()).toMatchObject({ isAuthenticated: true, name: 'Sari', region: 'Bali', role: 'admin' });
        expect(window.localStorage.getItem('cf_profile_role')).toBe('admin');
    });

    it('does not bother the server for a visitor', async () => {
        store.dispatch(logout());
        await checkSession();
        expect(fetch).not.toHaveBeenCalled();
    });

    // The tabs of a browser share one session, and one place to remember who it is.
    it('leaves somebody alone who signed in on another tab', async () => {
        window.localStorage.setItem('cf_auth_id', 'u2');
        window.localStorage.setItem('cf_auth_token', 'token-u2');
        answer(200, signedIn('user', 'u2'));
        await checkSession();
        expect(auth().isAuthenticated).toBe(false);
        expect(window.localStorage.getItem('cf_auth_token')).toBe('token-u2');
        // They go to that account by now.
        expect(turnOffPush).not.toHaveBeenCalled();
    });

    // The answer is about the session before that. It also threw away what the browser
    // remembers of the new one, so that a reload signed them out as well.
    it.each([
        ['somebody else, here', 'u2', () => { store.dispatch(logout()); signInAs('u2'); }],
        ['the same person, here', 'u1', () => { store.dispatch(logout()); signInAs('u1', 'new-token'); }],
        ['the same person, on another tab', 'u1', () => remember('u1', 'new-token')],
    ])('does not sign out who signed in in the meantime: %s', async (_who, userId, signInAgain) => {
        const arrive = slowAnswer();
        const check = checkSession();
        signInAgain();
        const token = window.localStorage.getItem('cf_auth_token');
        answer(200, signedIn('user', userId));
        arrive(NOBODY);
        await check;
        expect(auth()).toMatchObject({ isAuthenticated: true, userId });
        expect(window.localStorage.getItem('cf_auth_token')).toBe(token);
    });

    // Every request is about the other account by now, whether or not the server says so.
    it('ends when another account signed in on another tab, also without an answer', async () => {
        remember('u2');
        vi.mocked(fetch).mockRejectedValueOnce(new TypeError('Failed to fetch'));
        await checkSession();
        expect(auth()).toMatchObject({ isAuthenticated: false });
        expect(auth().notice).toBeTruthy();
        expect(window.localStorage.getItem('cf_auth_token')).toBe('token-u2');
    });

    describe('without being asked to', () => {
        let stopWatching: () => void;
        beforeEach(async () => {
            answer(200, signedIn());
            stopWatching = watchSession();
            await settle();
        });
        afterEach(() => stopWatching());

        it('looks when the app opens', () => {
            expect(fetch).toHaveBeenCalledTimes(1);
            expect(auth().isAuthenticated).toBe(true);
        });

        it('looks once, however many requests were refused', async () => {
            answer(401, { message: 'Unauthorized' });
            answer(401, { message: 'Unauthorized' });
            answer(200, NOBODY);
            await Promise.all([apiRequest('/vehicles'), apiRequest('/profile')]);
            await settle();
            expect(fetch).toHaveBeenCalledTimes(1 + 3);
            expect(auth().isAuthenticated).toBe(false);
        });

        // The password was changed on another tab at that very moment, or it was about
        // something that is not theirs.
        it.each([401, 403])('keeps somebody signed in after a %i that was not about them', async (status) => {
            answer(status, { message: 'Forbidden' });
            answer(200, signedIn());
            await apiRequest('/vehicles');
            await settle();
            expect(auth().isAuthenticated).toBe(true);
        });

        // This tab went on buying tickets, for the account that signed in on the other.
        it('looks when somebody else signs in on another tab', async () => {
            remember('u2');
            answer(200, signedIn('user', 'u2'));
            window.dispatchEvent(new StorageEvent('storage', { key: 'cf_auth_id', oldValue: 'u1', newValue: 'u2' }));
            await settle();
            expect(auth().isAuthenticated).toBe(false);
        });

        // The question that was already out had been answered for the account before.
        it('looks once more when that happens while it is looking', async () => {
            const arrive = slowAnswer();
            void checkSession();
            remember('u2');
            window.dispatchEvent(new StorageEvent('storage', { key: 'cf_auth_id', oldValue: 'u1', newValue: 'u2' }));
            answer(200, signedIn('user', 'u2'));
            arrive(signedIn());
            await settle();
            expect(auth().isAuthenticated).toBe(false);
        });

        // "Clear browsing data" does not say which keys are gone.
        it('looks when the browser forgets everything', async () => {
            window.localStorage.clear();
            answer(200, NOBODY);
            window.dispatchEvent(new StorageEvent('storage', { key: null }));
            await settle();
            expect(auth().isAuthenticated).toBe(false);
        });

        describe('after the session has ended', () => {
            const signInOnAnotherTab = (userId: string) => {
                remember(userId);
                window.dispatchEvent(new StorageEvent('storage', { key: 'cf_auth_id', newValue: userId }));
                return settle();
            };
            beforeEach(async () => {
                answer(200, NOBODY);
                await checkSession();
                expect(auth()).toMatchObject({ isAuthenticated: false, notice: expect.any(String) });
                vi.mocked(fetch).mockClear();
            });

            // It kept asking to log in, while the browser was signed in again.
            it('takes over who signs in on another tab', async () => {
                answer(200, signedIn('admin'));
                await signInOnAnotherTab('u1');
                expect(auth()).toMatchObject({
                    isAuthenticated: true,
                    userId: 'u1',
                    email: 'u1@b.test',
                    role: 'admin',
                    notice: null,
                });
            });

            it.each([
                ['the server does not know them', () => answer(200, NOBODY)],
                ['the server says somebody else', () => answer(200, signedIn('user', 'u3'))],
                ['the server does not answer', () => vi.mocked(fetch).mockRejectedValueOnce(new TypeError('Failed to fetch'))],
            ])('stays signed out when %s', async (_why, arrange) => {
                arrange();
                await signInOnAnotherTab('u1');
                expect(auth().isAuthenticated).toBe(false);
            });
        });

        it('does not look when another tab remembers something else', async () => {
            window.dispatchEvent(new StorageEvent('storage', { key: 'cf_active_car_id', newValue: 'c2' }));
            await settle();
            expect(fetch).toHaveBeenCalledTimes(1);
        });
    });
});
