import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import authReducer, { type AuthState } from '../../../features/auth/authSlice';

const updateProfileRequest = vi.fn();
const changePasswordRequest = vi.fn();
const changeEmailRequest = vi.fn();
vi.mock('../profileRequests', () => ({
    updateProfileRequest: (...args: unknown[]) => updateProfileRequest(...args),
    changePasswordRequest: (...args: unknown[]) => changePasswordRequest(...args),
    changeEmailRequest: (...args: unknown[]) => changeEmailRequest(...args),
}));
vi.mock('../../../api/vehicles', () => ({
    fetchMyVehicles: vi.fn(async () => ({
        ok: true,
        vehicles: [{ id: 'car-1', name: 'Tesla', connector_type: ['CCS2'], active: true }],
    })),
}));
vi.mock('../../../api/reservations', () => ({
    fetchMyReservations: vi.fn(async () => ({ ok: true, reservations: [] })),
    cancelReservation: vi.fn(),
}));
vi.mock('../../../api/chargingHistory', () => ({
    fetchChargingMonth: vi.fn(async () => ({
        ok: true,
        history: [],
        total: { sessions: 0, deliveredKwh: 0, amountIdr: 0, unpriced: 0 },
    })),
}));
const photo = new File(['x'], 'photo.jpg', { type: 'image/jpeg' });
vi.mock('../../../utils/photo', () => ({ shrinkPhoto: vi.fn(async () => photo) }));

const syncPush = vi.hoisted(() => vi.fn());
vi.mock('../../../utils/push', () => ({ syncPush }));

import ProfilePage from '../index';

let image: string | null;

const show = async (auth: { name?: string | null; region?: string | null } = {}) => {
    const store = configureStore({
        reducer: { auth: authReducer },
        preloadedState: {
            auth: {
                isAuthenticated: true,
                email: 'sari@mail.test',
                userId: 'u1',
                name: 'Sari',
                region: null,
                role: null,
                cars: [],
                activeCarId: null,
                notice: null,
                ...auth,
            } as AuthState,
        },
    });
    const router = createMemoryRouter(
        [{ path: '/profile', Component: ProfilePage, loader: () => ({ user: { image } }) }],
        { initialEntries: ['/profile'], hydrationData: { loaderData: {} } }
    );
    render(
        <Provider store={store}>
            <RouterProvider router={router} />
        </Provider>
    );
    // The first render in a run also loads everything it needs.
    await screen.findByText('Tesla', {}, { timeout: 5000 });
    return store;
};

describe('ProfilePage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        window.localStorage.clear();
        image = null;
        URL.createObjectURL = vi.fn(() => 'blob:preview');
        URL.revokeObjectURL = vi.fn();
    });

    // Signing out came first and the car last, a whole screen further down.
    it('puts the cars and the charging before the account settings', async () => {
        await show();
        expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual([
            'Sari',
            'Your cars',
            'Reservations',
            'Charging history',
            'Account',
        ]);
    });

    it('falls back to the address when there is no name', async () => {
        await show({ name: null });
        expect(screen.getByRole('heading', { level: 1, name: 'sari' })).toBeInTheDocument();
    });

    it('saves the profile and shows the new name and photo at once', async () => {
        updateProfileRequest.mockResolvedValue({ ok: true });
        const store = await show();
        fireEvent.click(screen.getByRole('button', { name: 'Edit profile' }));
        const dialog = await screen.findByRole('dialog', { name: 'Edit profile' });
        // No region was ever given, so none is filled in.
        expect(within(dialog).getByLabelText('Region')).toHaveValue('');
        fireEvent.change(within(dialog).getByLabelText(/Full name/), {
            target: { value: 'Sari Dewi' },
        });
        fireEvent.change(within(dialog).getByLabelText('Profile photo (optional)'), {
            target: { files: [new File(['x'], 'IMG_1.heic')] },
        });
        await waitFor(() => expect(dialog.querySelector('img')).toBeInTheDocument());

        image = 'https://x.test/new.jpg';
        fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(updateProfileRequest).toHaveBeenCalledWith({
            userId: 'u1',
            name: 'Sari Dewi',
            image: photo,
        });
        expect(screen.getByRole('heading', { level: 1, name: 'Sari Dewi' })).toBeInTheDocument();
        expect(store.getState().auth.name).toBe('Sari Dewi');
        // It took a reload of the page to see it.
        await waitFor(() =>
            expect(document.querySelector('img')).toHaveAttribute('src', 'https://x.test/new.jpg')
        );
    });

    // What the browser remembers can be older than what the server has.
    it('says nothing about a region that was left as it was', async () => {
        updateProfileRequest.mockResolvedValue({ ok: true });
        await show({ region: 'Bogor' });
        const save = async (region?: string) => {
            fireEvent.click(screen.getByRole('button', { name: 'Edit profile' }));
            const dialog = await screen.findByRole('dialog', { name: 'Edit profile' });
            if (region !== undefined) {
                fireEvent.change(within(dialog).getByLabelText('Region'), {
                    target: { value: region },
                });
            }
            fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
            await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
            return updateProfileRequest.mock.lastCall![0];
        };

        expect(await save()).toEqual({ userId: 'u1', name: 'Sari', image: null });
        expect(await save('')).toEqual({ userId: 'u1', name: 'Sari', region: '', image: null });
    });

    it('keeps the form open when saving fails, and forgets the error afterwards', async () => {
        updateProfileRequest.mockResolvedValue({ ok: false, error: 'No connection.' });
        await show();
        fireEvent.click(screen.getByRole('button', { name: 'Edit profile' }));
        fireEvent.click(await screen.findByRole('button', { name: 'Save changes' }));
        expect(await screen.findByText('No connection.')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

        fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
        await screen.findByRole('dialog', { name: 'Change password' });
        expect(screen.queryByText('No connection.')).not.toBeInTheDocument();
    });

    it('shows the new address, and remembers it', async () => {
        // The way the server keeps it.
        changeEmailRequest.mockResolvedValue({ ok: true, email: 'new@mail.test' });
        await show();
        fireEvent.click(screen.getByRole('button', { name: 'Change email' }));
        const dialog = within(screen.getByRole('dialog'));
        fireEvent.change(dialog.getByLabelText('New email'), { target: { value: 'New@Mail.test' } });
        fireEvent.change(dialog.getByLabelText('Current password'), { target: { value: 'secret1' } });
        fireEvent.click(dialog.getByRole('button', { name: 'Change email' }));

        expect(await screen.findByText(/From now on, sign in with new@mail\.test/)).toBeInTheDocument();
        expect(changeEmailRequest).toHaveBeenCalledWith({
            email: 'New@Mail.test',
            currentPassword: 'secret1',
        });
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(screen.getAllByText('new@mail.test').length).toBeGreaterThan(0);
        expect(screen.queryByText('sari@mail.test')).not.toBeInTheDocument();
        expect(localStorage.getItem('cf_auth_email')).toBe('new@mail.test');
    });

    it('says that the password was changed', async () => {
        changePasswordRequest.mockResolvedValue({ ok: true });
        await show();
        fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
        const dialog = await screen.findByRole('dialog', { name: 'Change password' });
        const type = (label: string, value: string) =>
            fireEvent.change(within(dialog).getByLabelText(label), { target: { value } });
        type('Current password', 'old-one-1');
        type('New password', 'new-one-1');
        type('Confirm new password', 'new-one-1');
        fireEvent.click(within(dialog).getByRole('button', { name: 'Update password' }));
        expect(await screen.findByText('Password updated.')).toBeInTheDocument();
        // The server has just forgotten every device of the account, this one too.
        expect(syncPush).toHaveBeenCalledTimes(1);
        await act(async () => {});
        expect(changePasswordRequest).toHaveBeenCalledWith({
            userId: 'u1',
            currentPassword: 'old-one-1',
            newPassword: 'new-one-1',
        });
    });
});
