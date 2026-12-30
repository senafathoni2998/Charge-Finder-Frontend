import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import AccountCard from '../AccountCard';

const show = (action = vi.fn(async () => null)) => {
    const props = { onEditProfile: vi.fn(), onChangeEmail: vi.fn(), onChangePassword: vi.fn() };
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
