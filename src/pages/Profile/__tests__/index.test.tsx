import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import authReducer, { type AuthState } from '../../../features/auth/authSlice';

const updateProfileRequest = vi.fn();
const changePasswordRequest = vi.fn();
const changeEmailRequest = vi.fn();
const ownDataRequest = vi.fn();
const deleteAccountRequest = vi.fn();
vi.mock('../profileRequests', () => ({
    updateProfileRequest: (...args: unknown[]) => updateProfileRequest(...args),
    changePasswordRequest: (...args: unknown[]) => changePasswordRequest(...args),
    changeEmailRequest: (...args: unknown[]) => changeEmailRequest(...args),
    ownDataRequest: (...args: unknown[]) => ownDataRequest(...args),
    deleteAccountRequest: (...args: unknown[]) => deleteAccountRequest(...args),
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
const requestResetLink = vi.hoisted(() => vi.fn());
vi.mock('../../Login/loginRoute', () => ({ requestResetLink }));
const photo = new File(['x'], 'photo.jpg', { type: 'image/jpeg' });
vi.mock('../../../utils/photo', () => ({ shrinkPhoto: vi.fn(async () => photo) }));

const saveJson = vi.hoisted(() => vi.fn());
vi.mock('../../../utils/saveFile', () => ({ saveJson }));
const syncPush = vi.hoisted(() => vi.fn());
vi.mock('../../../utils/push', () => ({ syncPush }));

import ProfilePage from '../index';

let image: string | null;
let hasPassword: boolean | undefined;
let hasGoogle: boolean | undefined;

const show = async (auth: { name?: string | null; region?: string | null; role?: string } = {}) => {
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
        [{ path: '/profile', Component: ProfilePage, loader: () => ({ user: { image, hasPassword, hasGoogle } }) }],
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
        hasPassword = undefined;
        hasGoogle = undefined;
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

    it('saves a copy of the data as a file, by the day', async () => {
        ownDataRequest.mockResolvedValue({ ok: true, data: { account: { name: 'Sari' } } });
        await show();
        fireEvent.click(screen.getByRole('button', { name: 'Download my data' }));
        await waitFor(() =>
            expect(saveJson).toHaveBeenCalledWith(
                expect.stringMatching(/^chargefinder-\d{4}-\d\d-\d\d\.json$/),
                { account: { name: 'Sari' } }
            )
        );
        expect(await screen.findByRole('alert')).toHaveTextContent('Your data is downloaded.');
    });

    it('says why there is no copy', async () => {
        ownDataRequest.mockResolvedValue({ ok: false, error: 'Too many requests, please slow down.' });
        await show();
        fireEvent.click(screen.getByRole('button', { name: 'Download my data' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('Too many requests, please slow down.');
        expect(saveJson).not.toHaveBeenCalled();
        expect(screen.getByRole('button', { name: 'Download my data' })).not.toHaveAttribute('aria-disabled', 'true');
    });

    describe('deleting the account', () => {
        const ask = async (auth = {}) => {
            const store = await show(auth);
            window.localStorage.setItem('cf_auth_email', 'sari@mail.test');
            // What signing in fills in the next time.
            window.localStorage.setItem('cf_login_email', 'sari@mail.test');
            fireEvent.click(screen.getByRole('button', { name: 'Delete account' }));
            const dialog = within(await screen.findByRole('dialog', { name: 'Delete your account?' }));
            fireEvent.change(dialog.getByLabelText('Current password'), { target: { value: 'secret1' } });
            fireEvent.click(dialog.getByRole('button', { name: 'Delete account' }));
            return { store, dialog };
        };

        it('forgets the account on this device, and says so', async () => {
            deleteAccountRequest.mockResolvedValue({ ok: true });
            const { store } = await ask();
            await waitFor(() => expect(store.getState().auth.isAuthenticated).toBe(false));
            expect(deleteAccountRequest).toHaveBeenCalledWith({ currentPassword: 'secret1' });
            expect(store.getState().auth.isFarewell).toBe(true);
            expect(window.localStorage.getItem('cf_auth_email')).toBeNull();
            expect(window.localStorage.getItem('cf_login_email')).toBeNull();
        });

        it('changes nothing when the password is wrong', async () => {
            deleteAccountRequest.mockResolvedValue({ ok: false, error: 'Current password is incorrect.' });
            const { store, dialog } = await ask();
            expect(await dialog.findByRole('alert')).toHaveTextContent('Current password is incorrect.');
            expect(store.getState().auth.isAuthenticated).toBe(true);
            expect(window.localStorage.getItem('cf_auth_email')).toBe('sari@mail.test');
        });

        it('is not there for an admin, who may be the last one', async () => {
            await show({ role: 'admin' });
            expect(screen.queryByRole('button', { name: 'Delete account' })).toBeNull();
        });
    });

    it('warns whoever signs in with Google before the address changes', async () => {
        hasGoogle = true;
        await show();
        await waitFor(() => {
            fireEvent.click(screen.getByRole('button', { name: 'Change email' }));
            expect(screen.getByRole('dialog')).toHaveTextContent(/Google as before/);
        });
    });

    // Whoever only signs in with Google.
    describe('without a password', () => {
        beforeEach(() => {
            hasPassword = false;
        });

        it.each(['Create a password', 'Change email'])('gets a link for the first one: %s', async (row) => {
            requestResetLink.mockResolvedValue({ ok: true });
            await show();
            fireEvent.click(await screen.findByRole('button', { name: 'Create a password' }));
            fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
            await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
            expect(requestResetLink).not.toHaveBeenCalled();

            fireEvent.click(screen.getByRole('button', { name: row }));
            const dialog = await screen.findByRole('dialog', { name: 'Create a password' });
            expect(dialog).toHaveTextContent(/sari@mail\.test.*in this browser/);
            fireEvent.click(within(dialog).getByRole('button', { name: 'Send link' }));
            expect(await screen.findByRole('alert')).toHaveTextContent(/on its way to sari@mail\.test/);
            expect(requestResetLink).toHaveBeenCalledExactlyOnceWith('sari@mail.test');
            await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        });

        it('hears why there is no link', async () => {
            requestResetLink.mockResolvedValue({ ok: false, error: 'Too many requests, please slow down.' });
            await show();
            fireEvent.click(await screen.findByRole('button', { name: 'Create a password' }));
            const dialog = within(await screen.findByRole('dialog', { name: 'Create a password' }));
            fireEvent.click(dialog.getByRole('button', { name: 'Send link' }));
            expect(await dialog.findByRole('alert')).toHaveTextContent('Too many requests, please slow down.');
        });

        it('can still be deleted, by typing the address', async () => {
            deleteAccountRequest.mockResolvedValue({ ok: true });
            const store = await show();
            await screen.findByRole('button', { name: 'Create a password' });
            fireEvent.click(screen.getByRole('button', { name: 'Delete account' }));
            const dialog = within(await screen.findByRole('dialog', { name: 'Delete your account?' }));
            fireEvent.change(dialog.getByLabelText('Your email address'), { target: { value: 'sari@mail.test' } });
            fireEvent.click(dialog.getByRole('button', { name: 'Delete account' }));
            await waitFor(() => expect(store.getState().auth.isAuthenticated).toBe(false));
            expect(deleteAccountRequest).toHaveBeenCalledWith({ email: 'sari@mail.test' });
        });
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
