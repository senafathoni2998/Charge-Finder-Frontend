import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const resetPasswordRequest = vi.fn();
vi.mock('../../Login/loginRoute', () => ({
    resetPasswordRequest: (...args: unknown[]) => resetPasswordRequest(...args),
}));

import ResetPasswordPage from '../index';

const open = (hash = '#head.body.sign') => {
    const router = createMemoryRouter(
        [
            { path: '/reset-password', element: <ResetPasswordPage /> },
            { path: '*', element: <p>Another page</p> },
        ],
        { initialEntries: [`/reset-password${hash}`] }
    );
    render(<RouterProvider router={router} />);
    return router;
};

const choose = (password: string, again = password) => {
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: password } });
    fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: again } });
    fireEvent.click(screen.getByRole('button', { name: 'Save password' }));
};

describe('ResetPasswordPage', () => {
    beforeEach(() => {
        resetPasswordRequest.mockReset().mockResolvedValue({ ok: true, email: 'rina@example.com' });
    });

    it('sets the new password with the link, and says what that did', async () => {
        const router = open();
        expect(screen.getByRole('heading', { name: 'Choose a new password' })).toBeInTheDocument();
        for (const label of ['New password', 'Confirm new password']) {
            // So that a password manager offers to make one, and keeps it.
            expect(screen.getByLabelText(label)).toHaveAttribute('autocomplete', 'new-password');
        }
        choose('secret123');
        // Names the account. Somebody can send you a link for theirs, and whatever you keep in
        // the app after that is theirs to see.
        expect(await screen.findByRole('alert')).toHaveTextContent(
            'Your password was changed. You are signed in here as rina@example.com, and signed out on other devices.'
        );
        expect(resetPasswordRequest).toHaveBeenCalledWith({
            token: 'head.body.sign',
            password: 'secret123',
        });
        // The link is used up, so there is nothing more to do here.
        expect(screen.queryByLabelText('New password')).not.toBeInTheDocument();
        expect(screen.queryByText('Ask for a new link')).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole('link', { name: 'Open the map' }));
        expect(await screen.findByText('Another page')).toBeInTheDocument();
        expect(router.state.location.pathname).toBe('/');
        expect(router.state.historyAction).toBe('REPLACE');
    });

    it('saves once, and takes the last answer away meanwhile', async () => {
        resetPasswordRequest.mockResolvedValue({ ok: false, error: 'Failed.' });
        open();
        choose('secret123');
        await screen.findByRole('alert');
        resetPasswordRequest.mockReturnValue(new Promise(() => {}));
        choose('secret123');
        expect(await screen.findByRole('button', { name: 'Saving…' })).toBeDisabled();
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    // The same as for a new account.
    it.each([
        ['short1', 'short1', 'Password must be at least 7 characters.'],
        ['longenough', 'longenough', 'Add at least one number.'],
        ['secret123', 'secret124', 'Passwords do not match.'],
    ])('does not take %s with %s', async (password, again, problem) => {
        open();
        choose(password, again);
        expect(await screen.findByText(problem)).toBeInTheDocument();
        expect(resetPasswordRequest).not.toHaveBeenCalled();
    });

    it('says why it did not work, and leads to a new link', async () => {
        resetPasswordRequest.mockResolvedValue({ ok: false, error: 'This link no longer works.' });
        const router = open();
        choose('secret123');
        await waitFor(() =>
            expect(screen.getByRole('alert')).toHaveTextContent('This link no longer works.')
        );
        expect(screen.getByLabelText('New password')).toHaveValue('secret123');
        fireEvent.click(screen.getByRole('link', { name: 'Ask for a new link' }));
        expect(await screen.findByText('Another page')).toBeInTheDocument();
        expect(router.state.location.pathname).toBe('/forgot-password');
    });

    // The link is used up. Saving again would say that it does not work, and to ask for a new one.
    it('leads to signing in when the password was changed but the browser did not keep that', async () => {
        resetPasswordRequest.mockResolvedValue({ ok: false, error: 'Changed, but.', notKept: true });
        const router = open();
        choose('secret123');
        expect(await screen.findByRole('alert')).toHaveTextContent('Changed, but.');
        expect(screen.queryByLabelText('New password')).not.toBeInTheDocument();
        expect(screen.queryByText('Ask for a new link')).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole('link', { name: 'Back to sign in' }));
        expect(await screen.findByText('Another page')).toBeInTheDocument();
        expect(router.state.location.pathname).toBe('/login');
        expect(router.state.historyAction).toBe('REPLACE');
    });

    // The answer can also get lost on the way, after the password was changed.
    it('has a way to signing in before that as well', async () => {
        const router = open();
        fireEvent.click(screen.getByRole('link', { name: 'Back to sign in' }));
        expect(await screen.findByText('Another page')).toBeInTheDocument();
        expect(router.state.location.pathname).toBe('/login');
    });

    // Only the part behind the # changes then, so the page stays. It still said that the link
    // does not work, about the new one.
    it('starts over with another link in the same tab', async () => {
        resetPasswordRequest.mockResolvedValue({ ok: false, error: 'This link no longer works.' });
        const router = open('#old');
        choose('secret123');
        await screen.findByRole('alert');
        await act(() => router.navigate('/reset-password#new'));
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        expect(screen.getByLabelText('New password')).toHaveValue('');
        choose('secret456');
        await waitFor(() =>
            expect(resetPasswordRequest).toHaveBeenLastCalledWith({ token: 'new', password: 'secret456' })
        );
    });

    // Copied by hand, or cut off by the email app.
    it('does not let somebody choose a password for nothing without the code', () => {
        open('');
        expect(screen.getByRole('alert')).toHaveTextContent('This link is not complete.');
        expect(screen.queryByLabelText('New password')).not.toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Ask for a new link' })).toBeInTheDocument();
    });
});
