import { configureStore } from '@reduxjs/toolkit';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
    fetchStationById: vi.fn(),
    fetchStationAvailability: vi.fn(),
    fetchActiveTicketForStation: vi.fn(),
    fetchMyVehicles: vi.fn(),
    createStationCheckIn: vi.fn(),
    fetchStationReports: vi.fn(),
    fetchStationReviews: vi.fn(),
    fetchMyStationReview: vi.fn(),
    setStationClosed: vi.fn(),
    addStationPicture: vi.fn(),
    changeStationPicture: vi.fn(),
    removeStationPicture: vi.fn(),
}));
vi.mock('../../../api/stations', () => api);
vi.mock('../../../api/tickets', () => api);
vi.mock('../../../api/vehicles', () => api);
vi.mock('../../../api/checkIns', () => api);
vi.mock('../../../api/reviews', () => api);
vi.mock('../../../api/adminStations', () => api);
vi.mock('../../../utils/session', () => ({ checkSession: vi.fn() }));

import authReducer from '../../../features/auth/authSlice';
import type { Station } from '../types';
import StationDetailPage from '../index';
import { makeStation } from './fixtures';

const makeReal = (over: Partial<Station> = {}) =>
    makeStation({
        name: 'PLN ULP Banjar',
        address: 'Banjar, Jawa Barat',
        source: { id: 480111, verifiedAt: '2026-11-12T00:00:00.000Z' },
        operator: 'PLN',
        status: 'UNKNOWN',
        connectors: [
            { type: 'CCS2', powerKW: 180, ports: 2 },
            { type: 'Type2', powerKW: 22, ports: 1 },
        ],
        pricing: { currency: 'IDR', perKwh: 2467 },
        ...over,
    });

const settle = () =>
    act(async () => {
        await new Promise((resolve) => setTimeout(resolve));
    });
const Elsewhere = () => {
    const { pathname, search } = useLocation();
    return <p>Went to {pathname + search}</p>;
};
const open = async (
    over: Partial<Station> = {},
    role: 'user' | 'admin' | null = null,
    answers = true
) => {
    if (answers) api.fetchStationById.mockResolvedValue({ ok: true, station: makeReal(over) });
    const store = configureStore({
        reducer: { auth: authReducer },
        preloadedState: {
            auth: {
                ...authReducer(undefined, { type: 'init' }),
                isAuthenticated: role !== null,
                userId: role && 'u1',
                role,
            },
        },
    });
    render(
        <Provider store={store}>
            <MemoryRouter initialEntries={['/station/s1']}>
                <Routes>
                    <Route path="/station/:id" element={<StationDetailPage />} />
                    <Route path="*" element={<Elsewhere />} />
                </Routes>
            </MemoryRouter>
        </Provider>
    );
    await settle();
};
const section = (name: string) => within(screen.getByRole('region', { name }));

describe('the page of a station that is really there', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.stubGlobal('WebSocket', class { close() {} });
        api.fetchStationAvailability.mockResolvedValue({ ok: false });
        api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: null });
        api.fetchMyVehicles.mockResolvedValue({ ok: true, vehicles: [] });
        api.fetchStationReports.mockResolvedValue({
            ok: true,
            reports: { days: 7, people: 0, outcomes: {}, latest: [] },
        });
        api.fetchStationReviews.mockResolvedValue({ ok: true, reviews: [], summary: null });
        api.fetchMyStationReview.mockResolvedValue({ ok: true, review: null });
    });
    afterEach(async () => {
        await settle();
        vi.unstubAllGlobals();
        Reflect.deleteProperty(navigator, 'geolocation');
    });

    it('leads there itself', async () => {
        await open();
        fireEvent.click(screen.getByRole('button', { name: 'Directions' }));
        expect(await screen.findByText('Went to /station/s1/route')).toBeInTheDocument();
    });

    it('does not lead to one that is not there any more', async () => {
        await open({ source: { id: 480111, gone: true } as Station['source'] });
        expect(screen.queryByRole('button', { name: 'Directions' })).not.toBeInTheDocument();
    });

    it('says what is there, and nothing about what is free', async () => {
        await open();
        expect(screen.getByRole('heading', { level: 1, name: 'PLN ULP Banjar' })).toBeInTheDocument();
        const connectors = section('Connectors');
        expect(connectors.getByText('180 kW')).toBeInTheDocument();
        expect(connectors.getByText('2 ports')).toBeInTheDocument();
        expect(connectors.getByText('1 port')).toBeInTheDocument();
        expect(connectors.queryByText(/free|full|live/i)).not.toBeInTheDocument();
        expect(screen.queryByText(/available|busy|offline/i)).not.toBeInTheDocument();
    });

    // Whoever buys something here has nothing: this app cannot start a charger of PLN.
    it.each([null, 'user', 'admin'] as const)('sells nothing (%s)', async (role) => {
        await open({}, role);
        for (const name of [/ticket/i, /reserve/i, /start charging/i, /log in/i]) {
            expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
        }
        expect(screen.queryByText('Reviews & ratings')).not.toBeInTheDocument();
    });

    it('tells a driver whether the car fits', async () => {
        api.fetchMyVehicles.mockResolvedValue({
            ok: true,
            vehicles: [{ id: 'v1', name: 'Ioniq 5', connector_type: ['CCS2'], active: true }],
        });
        await open({}, 'user');
        expect(screen.getByText('Fits Ioniq 5')).toBeInTheDocument();
    });

    // Most pages are of real stations. Each began as the page of a sample, with a card for
    // reviews, and asked for a ticket, free ports and reviews that are never there.
    it('is not taken for a sample until it has loaded', async () => {
        let answer = (_: unknown) => {};
        api.fetchStationById.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
        await open({}, 'user', false);
        expect(screen.queryByText('Reviews & ratings')).not.toBeInTheDocument();
        expect(screen.queryByText(/do not exist/)).not.toBeInTheDocument();

        await act(async () => answer({ ok: true, station: makeReal() }));
        expect(screen.getByRole('heading', { level: 1, name: 'PLN ULP Banjar' })).toBeInTheDocument();
        for (const request of [
            api.fetchStationAvailability,
            api.fetchActiveTicketForStation,
            api.fetchStationReviews,
            api.fetchMyStationReview,
        ]) {
            expect(request).not.toHaveBeenCalled();
        }
    });

    it('does not send anybody to a station that is no longer there', async () => {
        await open({ status: 'OFFLINE', source: { id: 1, gone: true } });
        expect(screen.queryByText('Directions')).not.toBeInTheDocument();
        expect(screen.getByText('Share')).toBeInTheDocument();
    });

    describe('where to charge', () => {
        it('leads to the app of the operator, and to the samples', async () => {
            await open();
            const panel = section('Charge here');
            expect(panel.getByText(/start, pay and see which ports are free in PLN Mobile/i)).toBeInTheDocument();
            expect(panel.getByRole('link', { name: 'PLN Mobile for Android' })).toHaveAttribute(
                'href',
                'https://play.google.com/store/apps/details?id=com.icon.pln123'
            );
            expect(panel.getByRole('link', { name: 'PLN Mobile for iPhone' })).toBeInTheDocument();
            expect(panel.getByRole('link', { name: 'Open the sample stations' })).toHaveAttribute('href', '/?samples=1');
        });

        // Its page in the stores does not mention it.
        it('does not promise that an app shows free ports when that is not known', async () => {
            await open({ operator: 'Charge+' });
            const panel = section('Charge here');
            expect(panel.getByText('Start and pay in Charge+.')).toBeInTheDocument();
            expect(panel.getByRole('link', { name: 'Charge+ for Android' })).toBeInTheDocument();
        });

        it.each([
            ['Shell Recharge', 'Run by Shell Recharge. Follow the instructions on the charger.'],
            [undefined, 'Nobody knows who runs it. Follow the instructions on the charger.'],
        ])('says what to do when there is no app to name: %s', async (operator, text) => {
            await open({ operator });
            const panel = section('Charge here');
            expect(panel.getByText(text)).toBeInTheDocument();
            expect(panel.queryByRole('link', { name: /Android/ })).not.toBeInTheDocument();
        });

        it.each([
            ['by an admin', { closedByAdmin: true }, 'This station is closed for now.'],
            ['at the source', { source: { id: 1, closed: true } }, 'This station is closed for now.'],
            ['because it is gone', { source: { id: 1, gone: true } }, 'This station is no longer there, according to Open Charge Map.'],
        ])('leads to another station when it is closed %s', async (_, patch, text) => {
            await open({ status: 'OFFLINE', ...patch });
            const panel = section('Charge here');
            expect(panel.getByText(text)).toBeInTheDocument();
            expect(panel.queryByRole('link', { name: /Android/ })).not.toBeInTheDocument();
            fireEvent.click(panel.getByRole('button', { name: 'Find another station' }));
            expect(screen.getByText('Went to /')).toBeInTheDocument();
        });
    });

    it('says whose price it is, and when nobody knows one', async () => {
        await open();
        const rates = section('Rates');
        expect(rates.getByText(/2,467/)).toBeInTheDocument();
        expect(rates.getByText('According to Open Charge Map. A service fee can come on top.')).toBeInTheDocument();
    });

    it('does not guess a price', async () => {
        await open({ pricing: { currency: 'IDR' } });
        expect(section('Rates').getByText('Nobody has written down what it costs.')).toBeInTheDocument();
    });

    // CC BY 4.0 asks for the name and the licence, where people see them.
    it('says where the data comes from, how old it is, and where to correct it', async () => {
        await open();
        expect(screen.getByRole('link', { name: 'Open Charge Map' })).toHaveAttribute('href', 'https://openchargemap.org');
        expect(screen.getByRole('link', { name: 'CC BY 4.0' })).toHaveAttribute(
            'href',
            'https://creativecommons.org/licenses/by/4.0/'
        );
        // The licence also asks to say that it was changed.
        expect(screen.getByText(/, adapted\./)).toBeInTheDocument();
        expect(screen.getByText(/checked there on November 12, 2026/)).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Correct this data' })).toHaveAttribute(
            'href',
            'https://openchargemap.org/poi/details/480111'
        );
    });

    it('takes a report, and shows it', async () => {
        Object.defineProperty(navigator, 'geolocation', {
            configurable: true,
            value: { getCurrentPosition: (ok: any) => ok({ coords: { latitude: -6.2009, longitude: 106.8167 } }) },
        });
        api.createStationCheckIn.mockResolvedValue({ ok: true });
        await open({}, 'user');
        expect(api.fetchStationReports).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByText('Report', { selector: 'button' }));
        await settle();
        const dialog = within(screen.getByRole('dialog'));
        fireEvent.click(dialog.getByText('It worked fine'));
        fireEvent.click(dialog.getByText('Send report', { selector: 'button' }));
        await waitFor(() =>
            expect(api.createStationCheckIn).toHaveBeenCalledWith(
                expect.objectContaining({ stationId: 's1', outcome: 'WORKING', lat: -6.2009 })
            )
        );
        // The page and the list of reports are asked for again.
        await waitFor(() => expect(api.fetchStationById).toHaveBeenCalledTimes(2));
        expect(api.fetchStationReports).toHaveBeenCalledTimes(2);
    });

    describe('for an admin', () => {
        it('can be closed, and says so', async () => {
            await open({}, 'admin');
            api.setStationClosed.mockResolvedValue({
                ok: true,
                station: makeReal({ status: 'OFFLINE', closedByAdmin: true }),
            });
            api.fetchStationById.mockResolvedValue({
                ok: true,
                station: makeReal({ status: 'OFFLINE', closedByAdmin: true }),
            });
            fireEvent.click(screen.getByRole('button', { name: 'Close this station' }));
            expect(await screen.findByRole('button', { name: 'Open again' })).toBeInTheDocument();
            expect(api.setStationClosed).toHaveBeenCalledWith('s1', true);
        });

        it('says why it did not work', async () => {
            await open({ status: 'OFFLINE', closedByAdmin: true }, 'admin');
            api.setStationClosed.mockResolvedValue({ ok: false, station: null, error: 'Too late.' });
            fireEvent.click(screen.getByRole('button', { name: 'Open again' }));
            expect(await screen.findByRole('alert')).toHaveTextContent('Too late.');
            expect(api.setStationClosed).toHaveBeenCalledWith('s1', false);
        });

        // Opening it here would not last until the next import.
        it('cannot be opened when it is closed at the source', async () => {
            await open({ status: 'OFFLINE', source: { id: 1, closed: true } }, 'admin');
            expect(screen.queryByRole('button', { name: /Open again|Close this/ })).not.toBeInTheDocument();
        });

        it('has nothing to do about one that is no longer there', async () => {
            await open({ status: 'OFFLINE', closedByAdmin: true, source: { id: 1, gone: true } }, 'admin');
            expect(screen.queryByRole('button', { name: /Open again|Close this/ })).not.toBeInTheDocument();
        });

        it('shows a photo as soon as it is uploaded', async () => {
            const picture = { id: 'p1', path: 'uploads/a.jpeg', thumb: 'uploads/b.jpeg', label: 'Gate 2' };
            await open({ pictures: [picture, { ...picture, id: 'p2', label: 'Cafe' }] }, 'admin');
            const shown = () => section('Photos of the station').getAllByRole('listitem').length;
            expect(shown()).toBe(2);
            api.removeStationPicture.mockResolvedValue({ ok: true, pictures: [picture] });
            // Without asking for the whole station again.
            api.fetchStationById.mockResolvedValue({ ok: false, station: null, error: 'No connection.' });
            fireEvent.click(section('Photos of the station').getByRole('button', { name: 'Remove: Cafe' }));
            fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove' }));
            // The page is hidden from assistive technology until the dialog is gone.
            await waitFor(() => expect(shown()).toBe(1));
            expect(screen.queryByAltText('Cafe')).not.toBeInTheDocument();
            expect(screen.getByAltText('Gate 2')).toBeInTheDocument();
        });

        it.each([null, 'user'] as const)('is only for an admin, not for %s', async (role) => {
            await open({}, role);
            expect(screen.queryByRole('button', { name: 'Close this station' })).not.toBeInTheDocument();
            expect(screen.queryByRole('region', { name: 'Photos of the station' })).not.toBeInTheDocument();
        });
    });

    // Every eight seconds for as long as the page is open, for something nobody knows.
    it('does not keep asking for free ports', async () => {
        vi.useFakeTimers();
        try {
            api.fetchStationById.mockResolvedValue({ ok: true, station: makeReal() });
            await act(async () => {
                void open();
                await vi.advanceTimersByTimeAsync(100);
            });
            const asked = api.fetchStationAvailability.mock.calls.length;
            await act(() => vi.advanceTimersByTimeAsync(60_000));
            expect(api.fetchStationAvailability.mock.calls.length).toBe(asked);
        } finally {
            vi.useRealTimers();
        }
    });
});

describe('the page of a sample', () => {
    beforeEach(() => {
        vi.stubGlobal('WebSocket', class { close() {} });
        api.fetchStationAvailability.mockResolvedValue({ ok: false });
        api.fetchMyVehicles.mockResolvedValue({ ok: true, vehicles: [] });
    });
    afterEach(() => vi.unstubAllGlobals());

    // Somebody can also come here by a link that was shared.
    it('says that it does not exist, and leads to the real ones', async () => {
        await open({ source: undefined, status: 'AVAILABLE' });
        expect(screen.getByText(/Sample stations do not exist/)).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Real stations' })).toHaveAttribute('href', '/');
    });

    it('goes back to the map of samples for another one', async () => {
        await open({ source: undefined, status: 'OFFLINE' });
        fireEvent.click(screen.getByRole('button', { name: 'Find another station' }));
        expect(screen.getByText('Went to /?samples=1')).toBeInTheDocument();
    });
});
