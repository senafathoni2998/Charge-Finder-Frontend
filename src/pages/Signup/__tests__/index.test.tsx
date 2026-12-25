import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';

const signupRequest = vi.fn();
vi.mock('../signupRoute', () => ({
    signupRequest: (...args: unknown[]) => signupRequest(...args),
}));

import SignupPage from '../index';

const open = (path = '/signup') => {
    const router = createMemoryRouter(
        [
            { path: '/signup', element: <SignupPage /> },
            { path: '*', element: <p>Another page</p> },
        ],
        { initialEntries: [path] }
    );
    render(<RouterProvider router={router} />);
    return router;
};

const fill = () => {
    const values = {
        Name: 'Jane Doe',
        Email: 'jane@example.com',
        Password: 'password123',
        'Confirm password': 'password123',
    };
    for (const [label, value] of Object.entries(values)) {
        fireEvent.change(screen.getByLabelText(label), { target: { value } });
    }
};
const signUp = () => fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

describe('SignupPage', () => {
    beforeEach(() => {
        signupRequest.mockReset().mockResolvedValue({ ok: true });
    });

    // Where to go after that is up to the guards. See router/__tests__/signIn.test.tsx.
    it('should make an account from what was typed', async () => {
        open();
        fill();
        signUp();
        await waitFor(() =>
            expect(signupRequest).toHaveBeenCalledWith({
                name: 'Jane Doe',
                region: '',
                email: 'jane@example.com',
                password: 'password123',
                remember: true,
                image: null,
            })
        );
    });

    it('should stay and say why when signing up fails', async () => {
        signupRequest.mockResolvedValue({ ok: false, error: 'Email already exists' });
        const router = open();
        fill();
        signUp();
        expect(await screen.findByText('Email already exists')).toBeInTheDocument();
        expect(router.state.location.pathname).toBe('/signup');
    });

    it('should take somebody who has an account to signing in, and still know where they were heading', async () => {
        const router = open('/signup?next=%2Fprofile');
        fireEvent.click(screen.getByText('Sign in'));
        expect(await screen.findByText('Another page')).toBeInTheDocument();
        expect(router.state.location.pathname + router.state.location.search).toBe(
            '/login?next=%2Fprofile'
        );
    });
});
