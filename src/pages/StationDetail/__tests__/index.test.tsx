import { configureStore } from '@reduxjs/toolkit';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
    fetchStationById: vi.fn(),
    fetchStationAvailability: vi.fn(),
    fetchActiveTicketForStation: vi.fn(),
    requestChargingTicket: vi.fn(),
    cancelTicketRequest: vi.fn(),
    fetchTicketQuote: vi.fn(),
    startChargingSession: vi.fn(),
    cancelChargingSession: vi.fn(),
    completeChargingSession: vi.fn(),
    fetchChargingHistory: vi.fn(),
    fetchMyVehicles: vi.fn(),
    createStationCheckIn: vi.fn(),
    fetchStationReports: vi.fn(),
    createReservation: vi.fn(),
    fetchReservationAvailability: vi.fn(),
    fetchStationReviews: vi.fn(),
    fetchMyStationReview: vi.fn(),
}));
vi.mock('../../../api/stations', () => api);
vi.mock('../../../api/tickets', () => api);
vi.mock('../../../api/charging', () => api);
vi.mock('../../../api/chargingHistory', () => api);
vi.mock('../../../api/vehicles', () => api);
vi.mock('../../../api/checkIns', () => api);
vi.mock('../../../api/reservations', () => api);
vi.mock('../../../api/reviews', () => api);

vi.mock('../../../utils/session', () => ({ checkSession: vi.fn() }));
const goTo = vi.hoisted(() => vi.fn());
vi.mock('../../../utils/goTo', () => ({ goTo }));
const push = vi.hoisted(() => ({
    turnOnPush: vi.fn(),
    isPushPossible: vi.fn(),
    fetchPushKey: vi.fn(),
    fetchWatch: vi.fn(),
    startWatch: vi.fn(),
    stopWatch: vi.fn(),
}));
vi.mock('../../../utils/push', () => push);
vi.mock('../../../api/push', () => push);

import authReducer, { sessionEnded } from '../../../features/auth/authSlice';
import StationDetailPage from '../index';
import { makeStation } from './fixtures';

class FakeSocket {
    static last: FakeSocket;
    onopen: (() => void) | null = null;
    onmessage: ((event: MessageEvent) => void) | null = null;
    onerror: (() => void) | null = null;
    onclose: ((event: { code: number }) => void) | null = null;
    close = vi.fn();
    constructor(public url: string) {
        FakeSocket.last = this;
    }
}
const say = (payload: Record<string, unknown>) =>
    act(async () => {
        FakeSocket.last.onmessage?.({ data: JSON.stringify(payload) } as MessageEvent);
    });

const vehicle = {
    id: 'v1',
    name: 'Ioniq 5',
    connector_type: ['CCS2'],
    batteryCapacity: 60,
    batteryPercent: 40,
    chargingStatus: 'IDLE',
    active: true,
};
const ticket = (over: Record<string, unknown> = {}) => ({
    id: 't1',
    ticketKwh: 20,
    chargingSpeed: 'NORMAL',
    amountIdr: 54000,
    pricePerKwhIdr: 2700,
    serviceFeeIdr: 0,
    chargingStatus: 'NOT_STARTED',
    ...over,
});
const running = ticket({
    chargingStatus: 'IN_PROGRESS',
    progressPercent: 0,
    batteryPercentage: 40,
});

const reported = (...outcomes: string[]) => ({
    ok: true,
    reports: {
        days: 7,
        people: outcomes.length,
        outcomes: {},
        latest: outcomes.map((outcome) => ({
            outcome,
            connectorType: null,
            createdAt: new Date().toISOString(),
        })),
    },
});

const NEAR = { latitude: -6.2008, longitude: 106.8166 };
const mockLocation = (permission: string, coords: typeof NEAR | null = NEAR) => {
    const getCurrentPosition = vi.fn((ok: any, fail: any) =>
        coords ? ok({ coords }) : fail({ message: '' })
    );
    Object.defineProperty(navigator, 'geolocation', {
        configurable: true,
        value: { getCurrentPosition },
    });
    Object.defineProperty(navigator, 'permissions', {
        configurable: true,
        value: { query: vi.fn().mockResolvedValue({ state: permission }) },
    });
    return getCurrentPosition;
};
const mockWidth = (wide: boolean) =>
    vi.stubGlobal('matchMedia', (query: string) => ({
        matches: wide,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
    }));

// Lets every answer from the pretend server arrive.
const settle = () =>
    act(async () => {
        await new Promise((resolve) => setTimeout(resolve));
    });

const Elsewhere = () => {
    const { pathname, search } = useLocation();
    return <p>Went to {pathname + search}</p>;
};
const openPage = async (signedIn = true, role: 'user' | 'admin' = 'user') => {
    const store = configureStore({
        reducer: { auth: authReducer },
        preloadedState: {
            auth: {
                isAuthenticated: signedIn,
                email: null,
                userId: signedIn ? 'u1' : null,
                name: null,
                region: null,
                role: signedIn ? role : null,
                cars: [],
                activeCarId: null,
                notice: null,
            },
        },
    });
    const view = render(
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
    return { ...view, store };
};
// By its text: looking a button up by its role takes jsdom seconds on this page.
const click = (name: string, inside: Pick<typeof screen, 'getByText'> = screen) =>
    fireEvent.click(inside.getByText(name, { selector: 'button' }));
const dialog = (name: string) => within(screen.getByRole('dialog', { name }));

describe('StationDetailPage', () => {
    it('is called after the station', async () => {
        await openPage(false);
        expect(document.title).toBe(`${makeStation().name} | Charge Finder Demo`);
    });

    it('leads there itself, also for a visitor', async () => {
        await openPage(false);
        click('Directions');
        await settle();
        expect(screen.getByText('Went to /station/s1/route')).toBeInTheDocument();
    });

    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
        vi.stubGlobal('WebSocket', FakeSocket);
        mockWidth(true);
        mockLocation('prompt');
        api.fetchStationById.mockResolvedValue({ ok: true, station: makeStation() });
        api.fetchStationAvailability.mockResolvedValue({ ok: false });
        api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: null });
        api.fetchMyVehicles.mockResolvedValue({ ok: true, vehicles: [vehicle] });
        api.fetchStationReviews.mockResolvedValue({ ok: true, reviews: [], summary: null });
        api.fetchStationReports.mockResolvedValue(reported());
        api.fetchMyStationReview.mockResolvedValue({ ok: true, review: null });
        api.fetchChargingHistory.mockResolvedValue({ ok: true, history: [] });
        api.fetchReservationAvailability.mockResolvedValue({ ok: false });
        push.turnOnPush.mockResolvedValue('on');
        push.isPushPossible.mockReturnValue(true);
        push.fetchPushKey.mockResolvedValue({ ok: true, key: 'key' });
        push.fetchWatch.mockResolvedValue({ ok: true, available: true, until: null });
        api.fetchTicketQuote.mockResolvedValue({
            ok: true,
            quote: { amountIdr: 97200, currency: 'IDR', pricePerKwhIdr: 2700 },
        });
    });
    afterEach(async () => {
        await settle();
        vi.unstubAllGlobals();
        Reflect.deleteProperty(navigator, 'geolocation');
        Reflect.deleteProperty(navigator, 'permissions');
        Reflect.deleteProperty(navigator, 'share');
    });

    // The page opened with a dead "Start charging" button. The one that mattered,
    // "Buy ticket", was further down in another card.
    it('turns the ticket button into the charging button', async () => {
        api.requestChargingTicket.mockResolvedValue({ ok: true, ticket: ticket() });
        await openPage();

        click('Buy ticket');
        const buying = dialog('Buy a ticket');
        await waitFor(() =>
            expect(buying.getByRole('button', { name: 'Buy ticket' })).toBeEnabled()
        );
        click('Buy ticket', buying);
        expect(await screen.findByText(/Your ticket is ready/)).toBeInTheDocument();
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(screen.queryByRole('button', { name: 'Buy ticket' })).not.toBeInTheDocument();
        click('Start charging');
        // On a phone the message lay over the buttons of the dialog.
        await waitFor(() =>
            expect(screen.queryByText(/Your ticket is ready/)).not.toBeInTheDocument()
        );
        expect(dialog('Start charging')).toBeTruthy();
    });

    describe('a ticket that is really paid', () => {
        const unpaid = ticket({
            payment: {
                status: 'PENDING',
                url: 'https://pay.test/1',
                expiresAt: new Date(Date.now() + 1_800_000).toISOString(),
            },
        });
        const paid = ticket({ payment: { status: 'PAID', method: 'credit_card' } });

        // Nobody knows the one card that works there, and could only have tried their own.
        it('gives a card to pay with, and leads to the page where it is paid', async () => {
            const quote = { amountIdr: 97200, pricePerKwhIdr: 2700, payable: true };
            api.fetchTicketQuote.mockResolvedValue({ ok: true, quote });
            api.requestChargingTicket.mockResolvedValue({ ok: true, ticket: unpaid });
            await openPage();
            click('Buy ticket');
            const buying = dialog('Buy a ticket');
            await waitFor(() => expect(buying.getByRole('button', { name: 'Pay' })).toBeEnabled());
            click('Pay', buying);
            const paying = within(await screen.findByRole('dialog', { name: 'Pay for your ticket' }));
            expect(paying.getByText('4811 1111 1111 1114')).toBeInTheDocument();
            expect(goTo).not.toHaveBeenCalled();
            click('Go to Midtrans', paying);
            expect(goTo).toHaveBeenCalledWith('https://pay.test/1');
            expect(screen.queryByText(/Your ticket is ready/)).not.toBeInTheDocument();
        });

        it('can still be paid by whoever came back without doing so', async () => {
            api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: unpaid });
            await openPage();
            click('Pay now');
            click('Later', dialog('Pay for your ticket'));
            await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
            expect(goTo).not.toHaveBeenCalled();
            click('Pay now');
            click('Go to Midtrans', dialog('Pay for your ticket'));
            expect(goTo).toHaveBeenCalledWith('https://pay.test/1');
        });

        it('does not ask for money any more once it is paid', async () => {
            vi.useFakeTimers({ shouldAdvanceTime: true });
            api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: unpaid });
            await openPage();
            click('Pay now');
            expect(dialog('Pay for your ticket')).toBeTruthy();
            // In another tab.
            api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: paid });
            await act(() => vi.advanceTimersByTimeAsync(5000));
            await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
            expect(screen.getByRole('button', { name: 'Start charging' })).toBeEnabled();
            vi.useRealTimers();
        });

        it.each([
            ['DONE', 'Your ticket is cancelled, and the money has gone back.'],
            ['PENDING', 'Your ticket is cancelled. The money goes back within a few minutes.'],
        ])('gives the money back when it is cancelled: %s', async (refund, text) => {
            api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: paid });
            api.cancelTicketRequest.mockResolvedValue({ ok: true, refund });
            await openPage();
            click('Cancel ticket');
            const asking = dialog('Cancel this ticket?');
            expect(asking.getByText(/54,000 goes back to where you paid it from/)).toBeInTheDocument();
            expect(api.cancelTicketRequest).not.toHaveBeenCalled();

            api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: null });
            click('Cancel ticket', asking);
            expect(await screen.findByText(text)).toBeInTheDocument();
            await waitFor(() =>
                expect(screen.getByText('Buy ticket', { selector: 'button' })).toBeInTheDocument()
            );
        });

        // The answer got lost, or another device was first.
        it('knows that it is cancelled when only the answer did not come', async () => {
            api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: paid });
            api.cancelTicketRequest.mockResolvedValue({ ok: false, error: 'It took too long.' });
            await openPage();
            click('Cancel ticket');
            api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: null });
            click('Cancel ticket', dialog('Cancel this ticket?'));
            expect(await screen.findByText(/The money goes back within a few minutes/)).toBeInTheDocument();
            await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        });

        // It just disappeared, and "Buy ticket" was back.
        it('says that the time to pay has run out', async () => {
            vi.useFakeTimers({ shouldAdvanceTime: true });
            api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: unpaid });
            await openPage();
            api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: null });
            await act(() => vi.advanceTimersByTimeAsync(5000));
            expect(screen.getByText(/not paid in time and is cancelled/)).toBeInTheDocument();
            vi.useRealTimers();
        });

        it('does not call an unpaid ticket valid at a station that is offline', async () => {
            api.fetchStationById.mockResolvedValue({ ok: true, station: makeStation({ status: 'OFFLINE' }) });
            api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: unpaid });
            await openPage();
            expect(screen.queryByText(/ticket stays valid/)).not.toBeInTheDocument();
            expect(screen.getByText(/not paid, so it is cancelled by itself/)).toBeInTheDocument();
        });

        it('says why it could not be cancelled', async () => {
            api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: paid });
            api.cancelTicketRequest.mockResolvedValue({ ok: false, error: 'No connection.' });
            await openPage();
            click('Cancel ticket');
            click('Cancel ticket', dialog('Cancel this ticket?'));
            expect(await screen.findByText('No connection.')).toBeInTheDocument();
        });
    });

    it('goes from starting to stopping to the result', async () => {
        api.fetchActiveTicketForStation.mockResolvedValueOnce({ ok: true, ticket: ticket() });
        api.startChargingSession.mockResolvedValue({ ok: true, ticket: running });
        api.cancelChargingSession.mockResolvedValue({
            ok: true,
            ticket: { ...running, progressPercent: 25, deliveredKwh: 5 },
        });
        await openPage();

        click('Start charging');
        api.fetchStationAvailability.mockClear();
        api.fetchMyVehicles.mockClear();
        click('Start charging', dialog('Start charging'));
        await waitFor(() => dialog('Charging'));
        expect(api.startChargingSession.mock.calls[0][0]).toMatchObject({
            stationId: 's1',
            connectorType: 'CCS2',
            vehicleId: 'v1',
        });
        // A port has just been taken, and the car is busy now.
        expect(api.fetchStationAvailability).toHaveBeenCalled();
        expect(api.fetchMyVehicles).toHaveBeenCalled();

        click('Stop charging', dialog('Charging'));
        click('Stop charging', dialog('Stop charging?'));
        const stopped = await screen.findByRole('dialog', { name: 'Charging stopped' });
        expect(within(stopped).getByText('5 kWh')).toBeInTheDocument();
        expect(within(stopped).getAllByText(/^IDR.54,000$/)).toHaveLength(2);
        click('Done', within(stopped));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(screen.getByRole('button', { name: 'Buy ticket' })).toBeEnabled();
    });

    it('sends a visitor to sign in and back again', async () => {
        await openPage(false);
        expect(screen.queryByRole('button', { name: 'Reserve' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Report' })).not.toBeInTheDocument();
        click('Log in to charge');
        expect(screen.getByText('Went to /login?next=%2Fstation%2Fs1')).toBeInTheDocument();
    });

    it('sends a driver without a car to add one and back again', async () => {
        api.fetchMyVehicles.mockResolvedValue({ ok: true, vehicles: [] });
        await openPage();
        click('Add your car');
        expect(
            screen.getByText('Went to /profile/cars/new?next=%2Fstation%2Fs1')
        ).toBeInTheDocument();
    });

    // The dialog stayed open, with an error that trying again could not get past.
    it('stops asking for a ticket when the session ends meanwhile', async () => {
        const { store } = await openPage();
        click('Buy ticket');
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        act(() => {
            store.dispatch(sessionEnded('Your session has expired.'));
        });
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(screen.getByRole('button', { name: 'Log in to charge' })).toBeEnabled();
    });

    // Anybody can share a station, signed in or not.
    it('keeps the share dialog open when the session ends meanwhile', async () => {
        const { store } = await openPage();
        click('Share');
        const shareDialog = screen.getByRole('dialog');
        act(() => {
            store.dispatch(sessionEnded('Your session has expired.'));
        });
        await settle();
        // One that is closing stays on the page for a moment, but fades from the start.
        expect(shareDialog).toBeVisible();
    });

    it('tells the driver when charging finishes while they look at something else', async () => {
        api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: running });
        await openPage();
        expect(screen.getByRole('button', { name: 'View charging' })).toBeEnabled();
        api.fetchMyVehicles.mockClear();
        await say({ type: 'completed', completedTicket: { batteryPercentage: 80 } });
        expect(
            screen.getByText('Your car finished charging at Central Plaza.')
        ).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Buy ticket' })).toBeEnabled();
        expect(api.fetchMyVehicles).toHaveBeenCalled();
    });

    // The station was asked about once, so it said "Charging" until the page was reloaded.
    it('no longer calls the station "Charging" after the session', async () => {
        api.fetchStationById.mockResolvedValue({
            ok: true,
            station: { ...makeStation(), isChargingHere: true },
        });
        api.fetchActiveTicketForStation.mockResolvedValueOnce({ ok: true, ticket: running });
        await openPage();
        expect(screen.getByText('Charging')).toBeInTheDocument();
        await say({ type: 'completed', completedTicket: {} });
        await settle();
        expect(screen.queryByText('Charging')).not.toBeInTheDocument();
        expect(screen.getByText('Available')).toBeInTheDocument();
    });

    // The end of a session is always announced, also with the reminder switched off.
    it('asks to send notifications whenever charging starts', async () => {
        api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: ticket() });
        api.startChargingSession.mockResolvedValue({ ok: true, ticket: running });
        await openPage();
        click('Start charging');
        const starting = dialog('Start charging');
        fireEvent.click(starting.getByLabelText(/^Tell me when the battery/, { selector: 'input[type=checkbox]' }));
        click('Start charging', starting);
        expect(api.startChargingSession.mock.calls[0][0].notifyAtPercent).toBeNull();
        expect(push.turnOnPush).toHaveBeenCalledTimes(1);
        await waitFor(() => dialog('Charging'));
    });

    // Whoever closed the app too early heard nothing, although it said that it may be closed.
    it('says when the app may be closed', async () => {
        let finish = (_state: string) => {};
        push.turnOnPush.mockImplementation((say: (progress: string) => void) => {
            say('connecting');
            return new Promise((resolve) => {
                finish = resolve;
            });
        });
        api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: ticket() });
        api.startChargingSession.mockResolvedValue({ ok: true, ticket: running });
        await openPage();
        click('Start charging');
        click('Start charging', dialog('Start charging'));
        await waitFor(() => dialog('Charging'));
        expect(dialog('Charging').getByText(/Keep the app open/)).toBeInTheDocument();
        await act(async () => finish('on'));
        expect(dialog('Charging').getByText(/also when the app is closed/)).toBeInTheDocument();

        // Looking again asks again, without going back to "not yet".
        click('Close', dialog('Charging'));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        click('View charging');
        expect(push.turnOnPush).toHaveBeenCalledTimes(2);
        expect(dialog('Charging').getByText(/also when the app is closed/)).toBeInTheDocument();
    });

    describe('hearing about a free port', () => {
        const ports = (ccs2: number, chademo: number) => ({
            ok: true,
            station: makeStation({
                connectors: [
                    { type: 'CCS2', powerKW: 100, ports: 2, availablePorts: ccs2 },
                    { type: 'CHAdeMO', powerKW: 50, ports: 2, availablePorts: chademo },
                ],
            }),
        });
        const offer = () => screen.queryByRole('button', { name: 'Tell me when a port is free' });

        it('is offered while every port that fits the car is taken', async () => {
            api.fetchStationById.mockResolvedValue(ports(0, 0));
            await openPage();
            expect(offer()).toBeInTheDocument();
            expect(push.fetchWatch).toHaveBeenCalledWith('s1', expect.anything());
        });

        // Also with a ticket: the main button then says "Start charging", and that ends in
        // a dialog that cannot start.
        it.each([null, ticket()])('is offered when only a plug of another car is free', async (has) => {
            api.fetchStationById.mockResolvedValue(ports(0, 2));
            api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: has });
            await openPage();
            expect(offer()).toBeInTheDocument();
        });

        it.each([
            ['there is one', true, () => ports(1, 0)],
            ['nobody is signed in', false, () => ports(0, 0)],
            [
                'the station is offline',
                true,
                () => ({ ok: true, station: { ...ports(0, 0).station, status: 'OFFLINE' as const } }),
            ],
        ])('is not offered when %s', async (_why, signedIn, station) => {
            api.fetchStationById.mockResolvedValue(station());
            await openPage(signedIn);
            expect(offer()).not.toBeInTheDocument();
            expect(push.fetchWatch).not.toHaveBeenCalled();
        });
    });

    it('goes to the reviews from the result', async () => {
        const scrollIntoView = vi.fn();
        Element.prototype.scrollIntoView = scrollIntoView;
        api.fetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: running });
        await openPage();
        click('View charging');
        await say({ type: 'completed', completedTicket: {} });
        click('Write a review', dialog('Charging complete'));
        await waitFor(() => expect(scrollIntoView).toHaveBeenCalled());
        Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
    });

    it('keeps the number of free ports up to date', async () => {
        const [ccs, type2] = makeStation().connectors;
        api.fetchStationAvailability.mockResolvedValue({
            ok: true,
            availability: {
                connectors: [{ ...ccs, availablePorts: 1 }, type2],
                status: 'AVAILABLE',
                lastUpdatedISO: new Date().toISOString(),
            },
        });
        await openPage();
        expect(screen.getByText('1 of 4 free')).toBeInTheDocument();
        expect(screen.getByText('Live')).toBeInTheDocument();
    });

    describe('location', () => {
        // The distance was measured from the middle of Jakarta for everyone.
        it('leaves out the distance until the location is known, and does not ask for it', async () => {
            const getCurrentPosition = mockLocation('prompt');
            await openPage();
            expect(getCurrentPosition).not.toHaveBeenCalled();
            expect(screen.queryByText(/ away$/)).not.toBeInTheDocument();
        });

        it('shows the distance when the location may be read', async () => {
            mockLocation('granted');
            await openPage();
            expect(screen.getByText(/^\d+ m away$/)).toBeInTheDocument();
        });

        // The location was never asked for, so the send button never came on.
        it('asks for it when the driver wants to report, and sends the real one', async () => {
            const getCurrentPosition = mockLocation('prompt');
            api.createStationCheckIn.mockResolvedValue({ ok: true });
            await openPage();
            const reports = screen.getByRole('region', { name: 'Driver reports' });
            expect(reports).toHaveTextContent('Nobody has reported');
            click('Report');
            expect(getCurrentPosition).toHaveBeenCalledTimes(1);
            api.fetchStationById.mockClear();
            api.fetchStationReports.mockResolvedValue(reported('WORKING'));
            click('Send report', dialog('How was it?'));
            expect(await screen.findByText(/^Thanks/)).toBeInTheDocument();
            expect(api.createStationCheckIn.mock.calls[0][0]).toMatchObject({
                stationId: 's1',
                outcome: 'WORKING',
                lat: NEAR.latitude,
                lng: NEAR.longitude,
            });
            // The trust score on this page has just changed, and so did the list.
            expect(api.fetchStationById).toHaveBeenCalled();
            await waitFor(() => expect(reports).toHaveTextContent('It worked fine'));
        });

        it('never makes one up', async () => {
            mockLocation('prompt', null);
            await openPage();
            click('Report');
            expect(
                dialog('How was it?').getByRole('button', { name: 'Send report' })
            ).toBeDisabled();
        });
    });

    it('confirms a reservation', async () => {
        api.createReservation.mockResolvedValue({ ok: true });
        await openPage();
        click('Reserve');
        click('Reserve', dialog('Reserve a slot'));
        expect(await screen.findByText(/You can see it on your profile/)).toBeInTheDocument();
        expect(api.createReservation.mock.calls[0][0]).toMatchObject({
            stationId: 's1',
            connectorType: 'CCS2',
            vehicleId: 'v1',
        });
    });

    describe('sharing', () => {
        const mockShare = (share: () => Promise<void>) =>
            Object.defineProperty(navigator, 'share', { configurable: true, value: share });

        it("uses the phone's own share menu", async () => {
            const share = vi.fn().mockResolvedValue(undefined);
            mockShare(share);
            await openPage();
            click('Share');
            expect(share).toHaveBeenCalledWith(
                expect.objectContaining({ url: `${window.location.origin}/station/s1` })
            );
        });

        // Closing the share menu opened a second one.
        it('leaves it at that when the menu is closed', async () => {
            mockShare(vi.fn().mockRejectedValue(new DOMException('', 'AbortError')));
            await openPage();
            click('Share');
            await settle();
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        });

        it('offers a link where there is no such menu', async () => {
            await openPage();
            click('Share');
            expect(dialog('Share').getByRole('button', { name: 'Copy link' })).toBeInTheDocument();
        });
    });

    describe('without a station to show', () => {
        it('says that it does not exist', async () => {
            api.fetchStationById.mockResolvedValue({ ok: false, station: null, notFound: true });
            await openPage();
            expect(screen.getByRole('heading', { name: 'Station not found' })).toBeInTheDocument();
            expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
            click('Back to map');
            expect(screen.getByText('Went to /')).toBeInTheDocument();
        });

        it('can try again when loading failed', async () => {
            api.fetchStationById.mockResolvedValueOnce({ ok: false, station: null });
            await openPage();
            expect(
                screen.getByRole('heading', { name: "We couldn't load this station" })
            ).toBeInTheDocument();
            click('Try again');
            expect(
                await screen.findByRole('heading', { name: 'Central Plaza' })
            ).toBeInTheDocument();
        });
    });

    it('lets only an admin look after its photos', async () => {
        await openPage(true, 'admin');
        expect(screen.getByRole('region', { name: 'Photos of the station' })).toBeInTheDocument();
        cleanup();
        await openPage(true, 'user');
        expect(screen.queryByRole('region', { name: 'Photos of the station' })).not.toBeInTheDocument();
    });

    it('keeps the main button in reach on a phone', async () => {
        mockWidth(false);
        await openPage();
        const panel = screen.getByRole('region', { name: 'Charge here' });
        expect(getComputedStyle(panel).position).toBe('fixed');
        expect(within(panel).getByRole('button', { name: 'Buy ticket' })).toBeEnabled();
    });
});
