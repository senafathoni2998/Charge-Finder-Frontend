import { describe, it, expect, vi, beforeEach } from 'vitest';
import i18n from '../../../i18n';
import { loginRequest, requestResetLink, resetPasswordRequest } from '../loginRoute';
import * as loginStorage from '../loginStorage';
import store from '../../../app/store';

// Mock dependencies
vi.mock('../loginStorage');

// Mock Redux store and authSlice
vi.mock('../../../app/store', () => ({
    default: {
        dispatch: vi.fn(),
    },
}));

vi.mock('../../../features/auth/authSlice', () => ({
    login: vi.fn(() => ({ type: 'login/test' })),
}));

// Input validation (email format, password presence) is now handled by the form
// via zodResolver(loginSchema) before loginRequest is ever called, so these tests
// cover only the API call + session side-effects.
describe('loginRequest', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.stubEnv('VITE_APP_BACKEND_URL', 'https://api.test.com');
    });

    // Signing in went round in circles: the app opened, asked who was there, heard
    // "nobody", and said that the session had expired.
    it('says so when the browser does not keep the session', async () => {
        global.fetch = vi
            .fn()
            .mockResolvedValueOnce(Response.json({ user: { id: 'u1', token: 'token' } }))
            .mockResolvedValueOnce(Response.json({ isLoggedIn: false, user: null }));

        const result = await loginRequest({ email: 'a@b.test', password: 'secret1', remember: true });

        expect(result).toEqual({
            ok: false,
            error: 'This browser did not keep you signed in. Allow cookies for this site, or try another browser.',
            notKept: true,
        });
        expect(fetch).toHaveBeenLastCalledWith(
            'https://api.test.com/auth/session',
            expect.objectContaining({ credentials: 'include', cache: 'no-store' })
        );
        expect(loginStorage.persistLoginSession).not.toHaveBeenCalled();
        expect(store.dispatch).not.toHaveBeenCalled();
    });

    it('returns an error when the backend URL is not configured', async () => {
        vi.stubEnv('VITE_APP_BACKEND_URL', '');

        const result = await loginRequest({
            email: 'test@example.com',
            password: 'password123',
            remember: false,
        });

        expect(result).toEqual({ ok: false, error: 'Backend URL is not configured.' });
    });

    it('calls the backend API with the correct payload', async () => {
        global.fetch = vi.fn(() =>
            Promise.resolve({
                ok: true,
                json: () => Promise.resolve({
                    user: {
                        id: 'user-123',
                        email: 'test@example.com',
                        name: 'Test User',
                        region: 'US',
                        role: 'user',
                        token: 'auth-token-456',
                    },
                }),
            })
        ) as any;

        const result = await loginRequest({
            email: 'test@example.com',
            password: 'password123',
            remember: true,
        });

        expect(fetch).toHaveBeenCalledWith(
            'https://api.test.com/auth/login',
            expect.objectContaining({
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    email: 'test@example.com',
                    password: 'password123',
                }),
            })
        );
        expect(result).toMatchObject({ ok: true });
    });

    it('returns an error when the backend returns a non-OK response', async () => {
        global.fetch = vi.fn(() =>
            Promise.resolve({
                ok: false,
                status: 401,
                json: () => Promise.resolve({ message: 'Invalid credentials' }),
            })
        ) as any;

        const result = await loginRequest({
            email: 'test@example.com',
            password: 'wrong-password',
            remember: false,
        });

        expect(result).toEqual({ ok: false, error: 'Invalid credentials' });
    });

    it('persists the login session with the correct data', async () => {
        global.fetch = vi.fn(() =>
            Promise.resolve({
                ok: true,
                json: () => Promise.resolve({
                    user: {
                        id: 'user-789',
                        email: 'persist@example.com',
                        name: 'Persist User',
                        region: 'EU',
                        role: 'admin',
                        token: 'persist-token',
                    },
                }),
            })
        ) as any;

        await loginRequest({
            email: 'persist@example.com',
            password: 'password123',
            remember: true,
        });

        expect(loginStorage.persistLoginSession).toHaveBeenCalledWith({
            token: 'persist-token',
            userId: 'user-789',
            email: 'persist@example.com',
            region: 'EU',
            role: 'admin',
            remember: true,
        });
    });

    it('handles missing user data gracefully', async () => {
        global.fetch = vi.fn(() =>
            Promise.resolve({
                ok: true,
                json: () => Promise.resolve({ user: {} }),
            })
        ) as any;

        await loginRequest({
            email: 'test@example.com',
            password: 'password123',
            remember: false,
        });

        expect(loginStorage.persistLoginSession).toHaveBeenCalledWith(
            expect.objectContaining({
                token: undefined,
                userId: '',
                email: 'test@example.com',
                region: null,
            })
        );
    });

    it('coerces a numeric user id to a string', async () => {
        global.fetch = vi.fn(() =>
            Promise.resolve({
                ok: true,
                json: () => Promise.resolve({
                    user: { id: 12345, email: 'numeric@example.com' },
                }),
            })
        ) as any;

        await loginRequest({
            email: 'numeric@example.com',
            password: 'password123',
            remember: false,
        });

        expect(loginStorage.persistLoginSession).toHaveBeenCalledWith(
            expect.objectContaining({ userId: '12345' })
        );
    });

    it('handles network errors', async () => {
        global.fetch = vi.fn(() => Promise.reject(new Error('Network error'))) as any;

        const result = await loginRequest({
            email: 'test@example.com',
            password: 'password123',
            remember: false,
        });

        expect(result).toEqual({ ok: false, error: 'Network error' });
    });

    it('returns { ok: true } on a successful login', async () => {
        global.fetch = vi.fn(() =>
            Promise.resolve({
                ok: true,
                json: () => Promise.resolve({
                    user: { id: 'user-123', email: 'test@example.com' },
                }),
            })
        ) as any;

        const result = await loginRequest({
            email: 'test@example.com',
            password: 'password123',
            remember: false,
        });

        expect(result).toMatchObject({ ok: true });
    });
});

describe('resetPasswordRequest', () => {
    const USER = { id: 'u1', email: 'rina@example.com', name: 'Rina', role: 'user', token: 'token' };

    beforeEach(() => {
        vi.clearAllMocks();
        vi.stubEnv('VITE_APP_BACKEND_URL', 'https://api.test.com');
        global.fetch = vi.fn(async (url) =>
            Response.json(String(url).endsWith('/auth/session') ? { isLoggedIn: true } : { user: USER })
        );
    });

    // Whether to remember the email was decided when they last signed in here.
    it.each([
        ['rina@example.com', true],
        [null, false],
        // Of somebody else, on a device that they share.
        ['sari@example.com', false],
    ])('signs in with the new password, and remembers no more than before (%s)', async (kept, remember) => {
        vi.mocked(loginStorage.getRememberedLoginEmail).mockReturnValue(kept);

        expect(await resetPasswordRequest({ token: 'a.b.c', password: 'secret123' })).toEqual({
            ok: true,
            email: 'rina@example.com',
        });

        expect(fetch).toHaveBeenCalledWith(
            'https://api.test.com/auth/reset-password',
            expect.objectContaining({
                method: 'POST',
                credentials: 'include',
                body: JSON.stringify({ token: 'a.b.c', password: 'secret123' }),
            })
        );
        expect(loginStorage.persistLoginSession).toHaveBeenCalledWith(
            expect.objectContaining({ userId: 'u1', email: 'rina@example.com', token: 'token', remember })
        );
        expect(store.dispatch).toHaveBeenCalledTimes(1);
    });

    // The link is used up by then, so trying again would only say that it does not work.
    it('says that the password was changed when the browser does not stay signed in', async () => {
        global.fetch = vi.fn(async (url) =>
            Response.json(String(url).endsWith('/auth/session') ? { isLoggedIn: false } : { user: USER })
        );
        expect(await resetPasswordRequest({ token: 'a.b.c', password: 'secret123' })).toEqual({
            ok: false,
            error: expect.stringMatching(/^Your password was changed, but .* Allow cookies/),
            notKept: true,
        });
        expect(store.dispatch).not.toHaveBeenCalled();
    });

    it('says why when the link does not work', async () => {
        global.fetch = vi.fn(async () =>
            Response.json({ message: 'This link no longer works. Ask for a new one.' }, { status: 422 })
        );
        expect(await resetPasswordRequest({ token: 'a.b.c', password: 'secret123' })).toEqual({
            ok: false,
            error: 'This link no longer works. Ask for a new one.',
        });
        expect(store.dispatch).not.toHaveBeenCalled();
    });
});

// Such as from a proxy, while the server is starting again.
it.each([
    [() => requestResetLink('rina@example.com'), 'Asking for the link failed. Try again.'],
    [() => resetPasswordRequest({ token: 'a', password: 'b' }), 'Changing the password failed. Try again.'],
])('has something to say when the answer has no message (%#)', async (ask, error) => {
    vi.stubEnv('VITE_APP_BACKEND_URL', 'https://api.test.com');
    global.fetch = vi.fn(async () => new Response('Bad gateway', { status: 502 }));
    expect(await ask()).toMatchObject({ ok: false, error });
});

describe('requestResetLink', () => {
    beforeEach(() => {
        vi.stubEnv('VITE_APP_BACKEND_URL', 'https://api.test.com');
    });

    it('asks for an email in the language of the app', async () => {
        global.fetch = vi.fn(async () => Response.json({}, { status: 202 }));
        await i18n.changeLanguage('id');
        const result = await requestResetLink('rina@example.com');
        await i18n.changeLanguage('en');

        expect(result).toMatchObject({ ok: true });
        expect(fetch).toHaveBeenCalledWith(
            'https://api.test.com/auth/forgot-password',
            expect.objectContaining({
                method: 'POST',
                body: JSON.stringify({ email: 'rina@example.com', language: 'id' }),
            })
        );
    });

    it('says so when the server cannot send any', async () => {
        const answer = { message: "Password reset isn't available yet." };
        global.fetch = vi.fn(async () => Response.json(answer, { status: 503 }));
        await i18n.changeLanguage('id');
        const result = await requestResetLink('rina@example.com');
        await i18n.changeLanguage('en');
        expect(result).toMatchObject({ ok: false, error: 'Reset kata sandi belum tersedia.' });
    });
});
