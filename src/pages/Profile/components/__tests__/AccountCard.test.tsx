import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import AccountCard from '../AccountCard';

const show = (
    action = vi.fn(async () => null),
    over: { downloading?: boolean; onDelete?: undefined; hasPassword?: boolean } = {}
) => {
    const props = {
        onEditProfile: vi.fn(),
        onChangeEmail: vi.fn(),
        onChangePassword: vi.fn(),
        onDownload: vi.fn(),
        onDelete: vi.fn() as (() => void) | undefined,
        downloading: false,
        hasPassword: true,
        ...over,
    };
    const router = createMemoryRouter(
        [
            {
                path: '/profile',
                element: <AccountCard {...props} />,
                action: async ({ request }) =>
                    (action as unknown as (intent: unknown) => unknown)(
                        (await request.formData()).get('intent')
                    ),
            },
        ],
        { initialEntries: ['/profile'] }
    );
    render(<RouterProvider router={router} />);
    return { ...props, action };
};

describe('AccountCard', () => {
    it('leads to the profile, the password and the language', () => {
        const { onEditProfile, onChangeEmail, onChangePassword } = show();
        fireEvent.click(screen.getByRole('button', { name: 'Edit profile' }));
        expect(onEditProfile).toHaveBeenCalledTimes(1);
        fireEvent.click(screen.getByRole('button', { name: 'Change email' }));
        expect(onChangeEmail).toHaveBeenCalledTimes(1);
        fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
        expect(onChangePassword).toHaveBeenCalledTimes(1);
        expect(screen.getByRole('group', { name: 'Change language' })).toBeInTheDocument();
    });

    it('does not speak of changing a password that is not there', () => {
        const { onChangePassword } = show(undefined, { hasPassword: false });
        expect(screen.queryByRole('button', { name: 'Change password' })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Create a password' }));
        expect(onChangePassword).toHaveBeenCalledTimes(1);
    });

    it('gives a copy of the data, once at a time', () => {
        const { onDownload } = show();
        fireEvent.click(screen.getByRole('button', { name: 'Download my data' }));
        expect(onDownload).toHaveBeenCalledTimes(1);
        cleanup();
        show(undefined, { downloading: true });
        expect(screen.getByRole('button', { name: 'Download my data' })).toHaveAttribute('aria-disabled', 'true');
    });

    it('leads to deleting the account, for whoever can', () => {
        const { onDelete } = show();
        fireEvent.click(screen.getByRole('button', { name: 'Delete account' }));
        expect(onDelete).toHaveBeenCalledTimes(1);
        cleanup();
        show(undefined, { onDelete: undefined });
        expect(screen.queryByRole('button', { name: 'Delete account' })).toBeNull();
    });

    // A slip of the finger on the way to signing out should not land there.
    it('keeps signing out last', () => {
        show();
        expect(screen.getAllByRole('button').pop()).toHaveTextContent('Sign out');
    });

    it('leads to the terms and the privacy', () => {
        show();
        expect(screen.getByRole('link', { name: 'Terms and Privacy' })).toHaveAttribute('href', '/terms');
    });

    it('signs out once, however often it is pressed', async () => {
        const action = vi.fn(() => new Promise<null>(() => {}));
        show(action);
        fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
        await waitFor(() => expect(action).toHaveBeenCalledWith('logout'));
        expect(screen.getByRole('button', { name: 'Sign out' })).toBeDisabled();
    });
});
