import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const createUser = vi.fn();
vi.mock('../../../api/users', () => ({
    createUser: (...args: unknown[]) => createUser(...args),
}));

import AddUserPage from '../index';

function Admin() {
    return <p>Admin page: {JSON.stringify(useLocation().state)}</p>;
}
const show = () =>
    render(
        <RouterProvider
            router={createMemoryRouter(
                [
                    { path: '/admin/users/new', Component: AddUserPage },
                    { path: '/admin', Component: Admin },
                ],
                { initialEntries: ['/admin/users/new'] }
            )}
        />
    );
const type = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
const send = () => fireEvent.click(screen.getByText('Create user', { selector: 'button' }));

describe('AddUserPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        createUser.mockResolvedValue({ ok: true });
    });

    it('creates the account and goes back to the list', async () => {
        show();
        type('Full name', ' Nadia Putri ');
        type('Email', 'nadia@mail.test');
        type('Password', 'rahasia1');
        type('Region (optional)', 'Jakarta');
        send();
        expect(await screen.findByText('Admin page: {"saved":"Nadia Putri"}')).toBeInTheDocument();
        expect(createUser).toHaveBeenCalledWith({
            name: 'Nadia Putri',
            email: 'nadia@mail.test',
            role: 'user',
            password: 'rahasia1',
            region: 'Jakarta',
        });
    });

    // Signing up does not ask for it either. The server refuses an empty one.
    it('does not need a region', async () => {
        show();
        type('Full name', 'Nadia Putri');
        type('Email', 'nadia@mail.test');
        type('Password', 'rahasia1');
        send();
        await waitFor(() => expect(createUser).toHaveBeenCalled());
        expect(createUser.mock.lastCall?.[0].region).toBeUndefined();
    });

    // The choices were "admin" and "user", whatever the language.
    it('can make somebody an admin', async () => {
        show();
        expect(screen.getByRole('combobox', { name: 'Role' })).toHaveTextContent('User');
        fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Role' }));
        fireEvent.click(screen.getByRole('option', { name: 'Admin' }));
        expect(screen.getByText('Can change stations and users.')).toBeInTheDocument();
        type('Full name', 'Nadia Putri');
        type('Email', 'nadia@mail.test');
        type('Password', 'rahasia1');
        send();
        await waitFor(() =>
            expect(createUser).toHaveBeenCalledWith(expect.objectContaining({ role: 'admin' }))
        );
    });

    it('says what the password needs before it goes wrong', async () => {
        show();
        expect(screen.getByText('At least 7 characters, including a number')).toBeInTheDocument();
        type('Password', 'abc');
        send();
        expect(
            await screen.findByText('Password must be at least 7 characters.')
        ).toBeInTheDocument();
        expect(screen.getByText('Name must be 2-50 characters.')).toBeInTheDocument();
        expect(createUser).not.toHaveBeenCalled();
    });

    it('keeps what was typed when the server says no', async () => {
        createUser.mockResolvedValue({ ok: false, error: 'Email is already in use.' });
        show();
        type('Full name', 'Nadia Putri');
        type('Email', 'nadia@mail.test');
        type('Password', 'rahasia1');
        send();
        expect(await screen.findByRole('alert')).toHaveTextContent('Email is already in use.');
        expect(screen.getByLabelText('Full name')).toHaveValue('Nadia Putri');
    });

    it('can be left', async () => {
        show();
        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        });
        expect(screen.getByText(/Admin page/)).toBeInTheDocument();
    });
});
