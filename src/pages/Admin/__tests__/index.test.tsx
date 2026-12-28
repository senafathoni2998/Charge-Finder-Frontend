import { configureStore } from '@reduxjs/toolkit';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import authReducer, { type AuthState } from '../../../features/auth/authSlice';

const api = {
    fetchStations: vi.fn(),
    deleteStation: vi.fn(),
    fetchStationIssues: vi.fn(),
    fetchUsers: vi.fn(),
    patchUser: vi.fn(),
    deleteUser: vi.fn(),
};
vi.mock('../../../api/stations', () => ({
    fetchStations: (...args: unknown[]) => api.fetchStations(...args),
}));
vi.mock('../../../api/adminStations', () => ({
    deleteStation: (...args: unknown[]) => api.deleteStation(...args),
    fetchStationIssues: (...args: unknown[]) => api.fetchStationIssues(...args),
}));
vi.mock('../../../api/users', () => ({
    fetchUsers: (...args: unknown[]) => api.fetchUsers(...args),
    patchUser: (...args: unknown[]) => api.patchUser(...args),
    deleteUser: (...args: unknown[]) => api.deleteUser(...args),
}));

import AdminPage from '../index';

const station = (id: string, more = {}) => ({
    id,
    name: `Station ${id}`,
    address: `Street ${id}`,
    status: 'AVAILABLE',
    lat: -6.2,
    lng: 106.8,
    lastUpdatedISO: new Date(Date.now() - 5 * 60_000).toISOString(),
    connectors: [{ type: 'CCS2', powerKW: 100, ports: 4, availablePorts: 3 }],
    ...more,
});
const user = (_id: string, name: string, more = {}) => ({
    _id,
    name,
    email: `${name.toLowerCase()}@mail.test`,
    role: 'user',
    status: 'active',
    ...more,
});

const stationsLoaded = (stations: unknown[]) =>
    api.fetchStations.mockResolvedValue({ ok: true, stations });
const usersLoaded = (users: unknown[], total = users.length) =>
    api.fetchUsers.mockResolvedValue({ ok: true, users, total });

const odd = (...ids: string[]) => ({
    ok: true,
    checked: 3,
    found: ids.length,
    stations: ids.map((id) => ({
        id,
        name: `Station ${id}`,
        address: `Street ${id}`,
        issues: [{ kind: 'notOnMap' }],
    })),
});

const show = async (state?: unknown) => {
    const store = configureStore({
        reducer: { auth: authReducer },
        preloadedState: {
            auth: {
                isAuthenticated: true,
                email: 'ana@mail.test',
                userId: 'u1',
                name: 'Ana',
                region: null,
                role: 'admin',
                cars: [],
                activeCarId: null,
                notice: null,
            } as AuthState,
        },
    });
    render(
        <Provider store={store}>
            <MemoryRouter initialEntries={[{ pathname: '/admin', state }]}>
                <AdminPage />
            </MemoryRouter>
        </Provider>
    );
    await act(async () => {});
};

const card = (title: string) =>
    within(screen.getByRole('region', { name: title }) as HTMLElement);
const stations = () => card('Sample stations');
const users = () => card('Users');
/** The names in a card, from top to bottom. */
const rows = (inside: ReturnType<typeof card>) =>
    inside.queryAllByRole('heading', { level: 3 }).map((name) => name.textContent);
const totals = () =>
    within(screen.getByRole('list', { name: 'Overview' }))
        .getAllByRole('listitem')
        .map((total) => total.textContent);
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const pick = async (row: string, action: string) => {
    fireEvent.click(button(`Actions for ${row}`));
    fireEvent.click(await screen.findByRole('menuitem', { name: action }));
    return within(await screen.findByRole('dialog'));
};

describe('AdminPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        window.confirm = vi.fn(() => {
            throw new Error('The app asks in its own words.');
        });
        stationsLoaded([
            station('b', { status: 'OFFLINE', address: 'Bandung' }),
            station('a', {
                connectors: [
                    { type: 'CCS2', powerKW: 100, ports: 4, availablePorts: 3 },
                    { type: 'Type2', powerKW: 22, ports: 6, availablePorts: 4 },
                ],
            }),
            station('c', { status: 'BUSY' }),
        ]);
        usersLoaded([
            user('u1', 'Ana', { role: 'admin' }),
            user('u2', 'Budi', { status: 'suspended' }),
            user('u3', 'Citra'),
        ]);
        api.deleteStation.mockResolvedValue({ ok: true });
        api.fetchStationIssues.mockResolvedValue(odd());
        api.patchUser.mockResolvedValue({ ok: true });
        api.deleteUser.mockResolvedValue({ ok: true });
    });

    it('starts with the stations that need a look, and looks again after a change', async () => {
        api.fetchStationIssues.mockResolvedValueOnce({ ...odd(), ok: false, error: 'Busy.' });
        api.fetchStationIssues.mockResolvedValue(odd('b'));
        await show();
        const issues = card('Needs a look');
        fireEvent.click(issues.getByRole('button', { name: 'Retry' }));
        await issues.findByText('Station b');
        expect(rows(issues)).toEqual(['Station b']);

        api.fetchStationIssues.mockResolvedValue(odd());
        const question = await pick('Station b', 'Delete');
        fireEvent.click(question.getByRole('button', { name: 'Delete' }));
        expect(await issues.findByText(/^Nothing odd about 3 sample stations/)).toBeInTheDocument();
    });

    // "100 users" used to be the size of the first page, not the number of users.
    it('counts everybody, not only the users on the first page', async () => {
        usersLoaded([user('u1', 'Ana', { role: 'admin' }), user('u3', 'Citra')], 640);
        await show();
        expect(totals()).toEqual([
            '3Sample stations1 available',
            '1Offline samples',
            '640Users',
            '1Admins',
        ]);
        expect(users().getByText(/Only 2 of the 640 users are listed/)).toBeInTheDocument();
    });

    it('mentions suspended users next to the number of users', async () => {
        await show();
        expect(totals()[2]).toBe('3Users1 suspended');
        expect(users().queryByText(/are listed/)).not.toBeInTheDocument();
    });

    // Saving a form leads back here, where nothing said that it had worked.
    it('says what was just saved, once', async () => {
        await show({ saved: 'Central Plaza' });
        const note = screen.getByText('Central Plaza was saved.');
        fireEvent.click(within(note.closest('[role=alert]') as HTMLElement).getByRole('button'));
        await waitFor(() => expect(note).not.toBeInTheDocument());
    });

    it('says nothing when nothing was saved', async () => {
        await show();
        expect(screen.queryByText(/was saved/)).not.toBeInTheDocument();
    });

    describe('stations', () => {
        it('shows how each one is doing, in words, and leads to changing it', async () => {
            await show();
            expect(rows(stations())).toEqual(['Station a', 'Station b', 'Station c']);
            const [first, second] = stations().getAllByRole('listitem');
            expect(first).toHaveTextContent('Available');
            expect(first).toHaveTextContent('7 of 10 ports free, CCS2, Type2');
            expect(first).toHaveTextContent('Updated 5 min ago');
            expect(second).toHaveTextContent('Offline');
            expect(within(first).getByRole('link', { name: 'Station a' })).toHaveAttribute(
                'href',
                '/admin/stations/a/edit'
            );
            expect(stations().getByRole('link', { name: 'Add station' })).toHaveAttribute(
                'href',
                '/admin/stations/new'
            );
        });

        // The browser keeps the list for a while. Straight after a change it still had
        // the old name.
        it('asks the server itself for the list', async () => {
            await show();
            expect(api.fetchStations).toHaveBeenCalledWith(
                expect.objectContaining({ fresh: true })
            );
        });

        it('can be searched and filtered', async () => {
            await show();
            const search = stations().getByRole('textbox', { name: 'Search stations' });
            fireEvent.change(search, { target: { value: 'bandung' } });
            expect(rows(stations())).toEqual(['Station b']);
            fireEvent.change(search, { target: { value: 'nowhere' } });
            expect(stations().getByText('No stations match.')).toBeInTheDocument();
            fireEvent.change(search, { target: { value: '' } });

            fireEvent.click(button('Filters'));
            fireEvent.click(button('Busy'));
            expect(rows(stations())).toEqual(['Station c']);
            expect(button('Filters (1)')).toBeInTheDocument();
            fireEvent.click(button('Reset filters'));
            fireEvent.click(button('Type2'));
            expect(rows(stations())).toEqual(['Station a']);
        });

        // "Type2, at least 50 kW" used to find a slow Type2 next to a fast CCS2.
        it('wants the type and the power on the same connector', async () => {
            await show();
            fireEvent.click(button('Filters'));
            fireEvent.click(button('Type2'));
            fireEvent.change(screen.getByRole('slider'), { target: { value: 50 } });
            expect(stations().getByText('No stations match.')).toBeInTheDocument();
        });

        // Everything at once made the page 23,000 pixels tall on a phone, with the users
        // at the bottom.
        it('starts with a few, and shows more when asked', async () => {
            stationsLoaded(
                Array.from({ length: 35 }, (_, i) => station(String(i + 100)))
            );
            await show();
            // By their text: this many rows make looking them up by role very slow.
            const inside = stations();
            const shown = () => inside.getAllByText(/^Station \d+$/).length;
            const more = () => inside.queryByText(/^Show more/, { selector: 'button' });
            expect(shown()).toBe(10);
            expect(more()).toHaveTextContent('Show more (25 left)');
            fireEvent.click(more()!);
            expect(shown()).toBe(30);
            expect(more()).toHaveTextContent('Show more (5 left)');
            fireEvent.click(more()!);
            expect(shown()).toBe(35);
            expect(more()).toBeNull();
        });

        it('asks before deleting one, and says so when that fails', async () => {
            api.deleteStation.mockResolvedValueOnce({ ok: false, error: 'Not now.' });
            await show();
            const dialog = await pick('Station b', 'Delete');
            expect(dialog.getByText('Delete Station b?')).toBeInTheDocument();
            expect(api.deleteStation).not.toHaveBeenCalled();

            fireEvent.click(dialog.getByRole('button', { name: 'Delete' }));
            expect(await dialog.findByText('Not now.')).toBeInTheDocument();

            stationsLoaded([station('a'), station('c')]);
            fireEvent.click(dialog.getByRole('button', { name: 'Delete' }));
            await waitFor(() => expect(rows(stations())).toEqual(['Station a', 'Station c']));
            expect(api.deleteStation).toHaveBeenLastCalledWith('b');
        });

        it('shows what is left when somebody else was first', async () => {
            await show();
            const dialog = await pick('Station b', 'Delete');
            api.deleteStation.mockResolvedValue({ ok: false, error: 'Station not found.' });
            stationsLoaded([station('a'), station('c')]);
            fireEvent.click(dialog.getByRole('button', { name: 'Delete' }));
            expect(await dialog.findByText('Station not found.')).toBeInTheDocument();
            await waitFor(() => expect(screen.queryByText('Station b')).toBeNull());
        });

        it('says when there are none yet', async () => {
            stationsLoaded([]);
            await show();
            expect(stations().getByText('No stations yet.')).toBeInTheDocument();
        });

        it('can be asked for again when they did not load', async () => {
            api.fetchStations.mockResolvedValueOnce({ ok: false, stations: [], error: 'No answer.' });
            await show();
            expect(stations().getByText('No answer.')).toBeInTheDocument();
            fireEvent.click(stations().getByRole('button', { name: 'Retry' }));
            await waitFor(() => expect(rows(stations())).toHaveLength(3));
        });
    });

    describe('users', () => {
        it('starts with whoever signed up last, and only names what is out of the ordinary', async () => {
            await show();
            expect(users().getAllByRole('listitem').map((row) => row.textContent)).toEqual([
                'Citracitra@mail.test',
                'BudiSuspendedbudi@mail.test',
                'AnaYouAdminana@mail.test',
            ]);
        });

        // The search field was there, but nothing happened when typing in it.
        it('can be searched by name and by email', async () => {
            await show();
            const search = users().getByRole('textbox', { name: 'Search users' });
            fireEvent.change(search, { target: { value: 'bud' } });
            expect(rows(users())).toEqual(['Budi']);
            fireEvent.change(search, { target: { value: 'CITRA@mail' } });
            expect(rows(users())).toEqual(['Citra']);
            fireEvent.change(search, { target: { value: 'nobody' } });
            expect(users().getByText('No users match.')).toBeInTheDocument();
        });

        // Only suspended users had a button, so nobody could be suspended.
        it('can suspend somebody', async () => {
            await show();
            const dialog = await pick('Citra', 'Suspend');
            expect(dialog.getByText('Suspend Citra?')).toBeInTheDocument();
            // Unlike the account, these do not come back.
            expect(
                dialog.getByText(/reservations that are not over yet are cancelled/)
            ).toBeInTheDocument();
            usersLoaded([user('u3', 'Citra', { status: 'suspended' })]);
            fireEvent.click(dialog.getByRole('button', { name: 'Suspend' }));
            await waitFor(() =>
                expect(users().getByRole('listitem')).toHaveTextContent('Suspended')
            );
            expect(api.patchUser).toHaveBeenCalledWith({
                userId: 'u3',
                data: { status: 'suspended' },
            });
        });

        it('can let somebody back in', async () => {
            await show();
            const dialog = await pick('Budi', 'Activate');
            fireEvent.click(dialog.getByRole('button', { name: 'Activate' }));
            await waitFor(() =>
                expect(api.patchUser).toHaveBeenCalledWith({
                    userId: 'u2',
                    data: { status: 'active' },
                })
            );
        });

        it('asks before deleting somebody, and says so when that fails', async () => {
            api.deleteUser.mockResolvedValue({ ok: false, error: 'Not now.' });
            await show();
            const dialog = await pick('Budi', 'Delete');
            expect(dialog.getByText('Delete Budi?')).toBeInTheDocument();
            expect(
                dialog.getByText(/reviews and condition reports stay, without a name/)
            ).toBeInTheDocument();
            fireEvent.click(dialog.getByRole('button', { name: 'Delete' }));
            expect(await dialog.findByText('Not now.')).toBeInTheDocument();
            expect(api.deleteUser).toHaveBeenCalledWith('u2');
        });

        // The server also answers with an error when somebody is gone but their photo is not.
        it('shows who is left, even when deleting somebody did not go well', async () => {
            await show();
            const dialog = await pick('Budi', 'Delete');
            api.deleteUser.mockResolvedValue({ ok: false, error: 'User deleted, but.' });
            usersLoaded([user('u1', 'Ana', { role: 'admin' }), user('u3', 'Citra')]);
            fireEvent.click(dialog.getByRole('button', { name: 'Delete' }));
            expect(await dialog.findByText('User deleted, but.')).toBeInTheDocument();
            await waitFor(() => expect(screen.queryByText('budi@mail.test')).toBeNull());
        });

        // The server lets admins delete themselves, which signs them out for good.
        it('does not let admins lock themselves out', async () => {
            await show();
            expect(button('Actions for Budi')).toBeInTheDocument();
            expect(screen.queryByRole('button', { name: 'Actions for Ana' })).toBeNull();
        });

        it('leads to adding one', async () => {
            await show();
            expect(users().getByRole('link', { name: 'Add user' })).toHaveAttribute(
                'href',
                '/admin/users/new'
            );
        });
    });
});
