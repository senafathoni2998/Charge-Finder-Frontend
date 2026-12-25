import { act, fireEvent, render, screen } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import authReducer, { login } from '../../features/auth/authSlice';
import { useDetour } from '../../hooks/useDetour';
import { RedirectIfAuth, RequireAuth } from '../guards';

const loginRequest = vi.fn();
const signupRequest = vi.fn();
vi.mock('../../pages/Login/loginRoute', () => ({
    loginRequest: (...args: unknown[]) => loginRequest(...args),
}));
vi.mock('../../pages/Signup/signupRoute', () => ({
    signupRequest: (...args: unknown[]) => signupRequest(...args),
}));

import LoginPage from '../../pages/Login';
import SignupPage from '../../pages/Signup';

function StationPage() {
    const detour = useDetour();
    return <button onClick={() => detour('/login')}>Log in to charge</button>;
}

const open = (addresses: string[], signedIn = false) => {
    const store = configureStore({ reducer: { auth: authReducer } });
    const signIn = () => store.dispatch(login({ email: 'me@example.com', userId: 'u1' } as never));
    if (signedIn) signIn();
    // Both requests keep the account themselves, before they answer.
    const succeed = async () => {
        signIn();
        return { ok: true };
    };
    loginRequest.mockImplementation(succeed);
    signupRequest.mockImplementation(succeed);
    const router = createMemoryRouter(
        [
            { path: '/', element: <p>Map</p> },
            { path: '/station/s1', element: <StationPage /> },
            { element: <RequireAuth />, children: [{ path: '/trip', element: <p>Trip</p> }] },
            {
                element: <RedirectIfAuth />,
                children: [
                    { path: '/login', element: <LoginPage /> },
                    { path: '/signup', element: <SignupPage /> },
                ],
            },
        ],
        { initialEntries: addresses }
    );
    render(
        <Provider store={store}>
            <RouterProvider router={router} />
        </Provider>
    );
    const at = () => router.state.location.pathname + router.state.location.search;
    const goBack = () =>
        act(async () => {
            await router.navigate(-1);
        });
    return { at, goBack };
};

const press = (name: string) =>
    act(async () => {
        fireEvent.click(screen.getByText(name));
    });
const send = async (name: string, fields: Record<string, string>) => {
    for (const [label, value] of Object.entries(fields)) {
        fireEvent.change(screen.getByLabelText(label), { target: { value } });
    }
    await act(async () => {
        fireEvent.click(screen.getByRole('button', { name }));
    });
};
const ACCOUNT = { Email: 'me@example.com', Password: 'secret123' };
const NEW_ACCOUNT = { ...ACCOUNT, Name: 'Jane Doe', 'Confirm password': 'secret123' };

describe('signing in', () => {
    beforeEach(() => {
        window.localStorage.clear();
        window.sessionStorage.clear();
    });

    // Back had to be pressed three times to get from the station to the map: signing in
    // had added the station to the history twice.
    it('returns to the page that asked for it, with Back as before', async () => {
        const { at, goBack } = open(['/', '/station/s1']);
        await press('Log in to charge');
        await send('Sign in', ACCOUNT);
        expect(at()).toBe('/station/s1');
        await goBack();
        expect(at()).toBe('/');
    });

    it('does the same for somebody who makes an account first', async () => {
        const { at, goBack } = open(['/', '/station/s1']);
        await press('Log in to charge');
        await press('Create an account');
        await send('Create account', NEW_ACCOUNT);
        expect(at()).toBe('/station/s1');
        await goBack();
        expect(at()).toBe('/');
    });

    it('continues to the page it stopped somebody at', async () => {
        const { at, goBack } = open(['/', '/trip']);
        expect(at()).toBe('/login?next=%2Ftrip');
        await send('Sign in', ACCOUNT);
        expect(at()).toBe('/trip');
        await goBack();
        expect(at()).toBe('/');
    });

    it('is skipped by somebody who has', () => {
        expect(open(['/login?next=%2Ftrip'], true).at()).toBe('/trip');
    });

    it('leads to the map when nothing asked for it, and never to another website', async () => {
        const { at } = open(['/login?next=%2F%2Fevil.example']);
        await send('Sign in', ACCOUNT);
        expect(at()).toBe('/');
    });
});
