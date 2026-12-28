import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const requestResetLink = vi.fn();
vi.mock('../../Login/loginRoute', () => ({
    requestResetLink: (...args: unknown[]) => requestResetLink(...args),
}));

import ForgotPasswordPage from '../index';

const open = (state?: object) => {
    const router = createMemoryRouter(
        [
            { path: '/forgot-password', element: <ForgotPasswordPage /> },
            { path: '*', element: <p>Another page</p> },
        ],
        { initialEntries: [{ pathname: '/forgot-password', search: '?next=%2Ftrip', state }] }
    );
    render(<RouterProvider router={router} />);
    return router;
};

const email = () => screen.getByRole('textbox', { name: 'Email' });
const type = (value: string) => fireEvent.change(email(), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('ForgotPasswordPage', () => {
    beforeEach(() => {
        requestResetLink.mockReset().mockResolvedValue({ ok: true });
    });

    it('asks for a link, for the email that was typed on the page before', async () => {
        open({ email: 'rina@example.com' });
        expect(screen.getByRole('heading', { name: 'Forgot your password?' })).toBeInTheDocument();
        expect(email()).toHaveValue('rina@example.com');
        expect(email()).toHaveAttribute('autocomplete', 'email');
        press('Send link');
        // It does not say whether there is such an account, so a typo has to be seen here.
        expect(await screen.findByRole('alert')).toHaveTextContent(
            'If there is an account with rina@example.com, a link is on its way. It works for 1 hour.'
        );
        expect(requestResetLink).toHaveBeenCalledWith('rina@example.com');
        expect(screen.getByText(/Look in your spam folder/)).toBeInTheDocument();
    });

    it('can send another one, also to another address', async () => {
        open({ email: 'rima@example.com' });
        press('Send link');
        await screen.findByRole('alert');
        type(' rina@example.com ');
        press('Send again');
        await waitFor(() =>
            expect(screen.getByRole('alert')).toHaveTextContent('an account with rina@example.com,')
        );
        expect(requestResetLink).toHaveBeenLastCalledWith('rina@example.com');
    });

    // One hour has room for five.
    it('sends one at a time, and takes the last answer away meanwhile', async () => {
        open({ email: 'rina@example.com' });
        requestResetLink.mockResolvedValue({ ok: false, error: 'Too many requests.' });
        press('Send link');
        await screen.findByRole('alert');
        requestResetLink.mockReturnValue(new Promise(() => {}));
        press('Send link');
        expect(await screen.findByRole('button', { name: 'Sending…' })).toBeDisabled();
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it.each(['', 'rina'])('needs an email address, not "%s"', async (value) => {
        open();
        type(value);
        press('Send link');
        expect(await screen.findByText('Please enter a valid email address.')).toBeInTheDocument();
        expect(requestResetLink).not.toHaveBeenCalled();
    });

    it('says what went wrong instead, also the second time', async () => {
        open({ email: 'rina@example.com' });
        press('Send link');
        await screen.findByRole('alert');
        requestResetLink.mockResolvedValue({ ok: false, error: 'Too many requests.' });
        press('Send again');
        await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Too many requests.'));
        expect(screen.queryByText(/on its way|spam/)).not.toBeInTheDocument();
    });

    it('goes back to signing in, which still knows the email and where they were heading', async () => {
        const router = open({ detour: true, email: 'rima@example.com' });
        type('rina@example.com');
        fireEvent.click(screen.getByText('Back to sign in'));
        expect(await screen.findByText('Another page')).toBeInTheDocument();
        expect(router.state.location).toMatchObject({
            pathname: '/login',
            search: '?next=%2Ftrip',
            state: { detour: true, email: 'rina@example.com' },
        });
        expect(router.state.historyAction).toBe('REPLACE');
    });
});
