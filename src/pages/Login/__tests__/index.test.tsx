import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, parsePath, RouterProvider } from 'react-router';
import store from '../../../app/store';
import { logout, sessionEnded } from '../../../features/auth/authSlice';

const loginRequest = vi.fn();
vi.mock('../loginRoute', () => ({
    loginRequest: (...args: unknown[]) => loginRequest(...args),
}));

import ChargeFinderLoginPage from '../index';

const open = (path = '/login', state?: object) => {
    const router = createMemoryRouter(
        [
            { path: '/login', element: <ChargeFinderLoginPage /> },
            { path: '*', element: <p>Another page</p> },
        ],
        { initialEntries: [{ ...parsePath(path), state }] }
    );
    render(
        <Provider store={store}>
            <RouterProvider router={router} />
        </Provider>
    );
    return router;
};

const type = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
const signIn = () => fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

describe('ChargeFinderLoginPage', () => {
    beforeEach(() => {
        loginRequest.mockReset().mockResolvedValue({ ok: true });
        window.localStorage.clear();
        store.dispatch(logout());
    });

    // Previously these asserted a prefilled demo email and password. Shipping
    // those guaranteed a failed first sign-in for every returning user: the form
    // arrived already populated with credentials that are not theirs.
    it('should start empty', () => {
        open();
        expect(screen.getByLabelText('Email')).toHaveValue('');
        expect(screen.getByLabelText('Password')).toHaveValue('');
    });

    it('should use the remembered email when present', () => {
        window.localStorage.setItem('cf_login_email', 'remembered@example.com');
        open();
        expect(screen.getByLabelText('Email')).toHaveValue('remembered@example.com');
        expect(screen.getByLabelText('Password')).toHaveValue('');
    });

    // Where to go after that is up to the guards. See router/__tests__/signIn.test.tsx.
    it('should sign in with what was typed', async () => {
        open();
        type('Email', 'me@example.com');
        type('Password', 'secret1');
        fireEvent.click(screen.getByRole('checkbox'));
        signIn();
        await waitFor(() =>
            expect(loginRequest).toHaveBeenCalledWith({
                email: 'me@example.com',
                password: 'secret1',
                remember: false,
            })
        );
    });

    it('should stay and say why when signing in fails', async () => {
        loginRequest.mockResolvedValue({ ok: false, error: 'Invalid email or password.' });
        const router = open();
        type('Email', 'me@example.com');
        type('Password', 'wrong');
        signIn();
        expect(await screen.findByText('Invalid email or password.')).toBeInTheDocument();
        expect(router.state.location.pathname).toBe('/login');
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));
        expect(screen.queryByText('Invalid email or password.')).not.toBeInTheDocument();
    });

    describe('for somebody who comes back from Google without being signed in', () => {
        it.each([
            ['failed', 'Signing in with Google failed. Try again.'],
            ['unverified', /has not checked/],
            ['known', /already an account with that email.*Forgot password/],
            ['closed', /signing up is closed/],
            ['suspended', 'This account is suspended.'],
            ['lost', /took too long.*allow cookies/],
            // Somebody made it up, or this page is older than the server.
            ['whatever', 'Signing in with Google failed. Try again.'],
            ['constructor', 'Signing in with Google failed. Try again.'],
            ['common:actions', 'Signing in with Google failed. Try again.'],
        ])('should say why: %s', (reason, text) => {
            open(`/login?google=${reason}&next=%2Ftrip`);
            expect(screen.getByRole('alert')).toHaveTextContent(text);
        });

        it('should say nothing when they changed their mind', () => {
            open('/login?google=cancelled&next=%2Ftrip');
            expect(screen.queryByRole('alert')).toBeNull();
        });

        // A reload, or coming back from signing up, would say it once more.
        it('should say it once, and still know where they were heading', async () => {
            const router = open('/login?google=failed&next=%2Ftrip', { email: 'rina@example.com' });
            await waitFor(() => expect(router.state.location.search).toBe('?next=%2Ftrip'));
            expect(router.state.historyAction).toBe('REPLACE');
            expect(router.state.location.state).toEqual({ email: 'rina@example.com' });
            expect(screen.getByRole('alert')).toBeInTheDocument();
            fireEvent.click(screen.getByRole('button', { name: 'Close' }));
            expect(screen.queryByRole('alert')).toBeNull();
        });
    });

    it('should say why the person was sent here, once', () => {
        store.dispatch(sessionEnded('Your session has expired.'));
        open();
        expect(screen.getByRole('alert')).toHaveTextContent('Your session has expired.');
        // The map would say it once more to somebody who goes back there.
        expect(store.getState().auth.notice).toBeNull();
    });

    it('should take somebody who forgot their password on, with what they typed', async () => {
        const router = open('/login?next=%2Ftrip', { detour: true });
        type('Email', 'rina@example.com');
        fireEvent.click(screen.getByText('Forgot password?'));
        expect(await screen.findByText('Another page')).toBeInTheDocument();
        expect(router.state.location).toMatchObject({
            pathname: '/forgot-password',
            search: '?next=%2Ftrip',
            state: { detour: true, email: 'rina@example.com' },
        });
        expect(router.state.historyAction).toBe('REPLACE');
    });

    it('should still have it when they come back', () => {
        window.localStorage.setItem('cf_login_email', 'remembered@example.com');
        open('/login', { email: 'rina@example.com' });
        expect(screen.getByLabelText('Email')).toHaveValue('rina@example.com');
    });

    // They went there by themselves, and left it empty.
    it('should use the remembered email when they come back with nothing', () => {
        window.localStorage.setItem('cf_login_email', 'remembered@example.com');
        open('/login', { email: '' });
        expect(screen.getByLabelText('Email')).toHaveValue('remembered@example.com');
    });

    it('should take somebody new to signing up, and still know where they were heading', async () => {
        const router = open('/login?next=%2Ftrip');
        fireEvent.click(screen.getByText('Create an account'));
        expect(await screen.findByText('Another page')).toBeInTheDocument();
        expect(router.state.location.pathname + router.state.location.search).toBe(
            '/signup?next=%2Ftrip'
        );
    });
});
