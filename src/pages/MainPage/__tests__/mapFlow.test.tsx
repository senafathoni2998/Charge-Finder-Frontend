import { useSyncExternalStore } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MainPage from '../index';
import authReducer from '../../../features/auth/authSlice';
import { fetchStations } from '../../../api/stations';
import { setActiveVehicleRequest } from '../../Profile/vehicleRequests';

const JAKARTA = { lat: -6.2, lng: 106.8167 };
const BOGOR = { lat: -6.5971, lng: 106.806 };

const station = (id: string, lat: number, lng: number, patch = {}) => ({
    id,
    name: `Station ${id}`,
    address: 'Somewhere',
    lat,
    lng,
    status: 'AVAILABLE',
    connectors: [{ type: 'CCS2', powerKW: 100, ports: 2, availablePorts: 1 }],
    lastUpdatedISO: new Date().toISOString(),
    photos: [],
    pricing: { currency: 'IDR', perKwh: 2500 },
    amenities: [],
    ...patch,
});

vi.mock('../../../api/stations', () => ({
    fetchStations: vi.fn(),
    fetchStationById: vi.fn(() => Promise.resolve({ ok: true, station: null })),
}));

// The cars stay the ones a test starts with.
vi.mock('../../../api/vehicles', () => ({
    fetchMyVehicles: vi.fn(async () => ({ ok: false, vehicles: [], error: 'offline' })),
}));
vi.mock('../../Profile/vehicleRequests', () => ({ setActiveVehicleRequest: vi.fn() }));

// The browser's location is the one thing these tests steer by hand.
let geo: any;
let geoChanged = () => {};
const subscribe = (listener: () => void) => {
    geoChanged = listener;
    return () => {};
};
vi.mock('../../../hooks/geolocation-hook', () => ({
    useGeoLocation: () => useSyncExternalStore(subscribe, () => geo),
}));
const setGeo = (patch: object) =>
    act(() => {
        geo = { ...geo, ...patch };
        geoChanged();
    });

let map: any;
vi.mock('../components/MapPanel', () => ({
    default: (props: any) => {
        map = props;
        return (
            <div>
                {props.search}
                {props.summary}
            </div>
        );
    },
}));

let panel: any;
vi.mock('../components/FiltersPanel', () => ({
    default: (props: any) => {
        panel = props;
        return <div data-testid="filters-panel">{props.notice}</div>;
    },
}));

let router: ReturnType<typeof createMemoryRouter>;
const url = () => decodeURIComponent(router.state.location.pathname + router.state.location.search);

const CAR = {
    id: 'car-1',
    name: 'Ioniq 5',
    connectorTypes: ['CCS2'],
    minKW: 50,
    batteryCapacity: 72,
};

function setup({ path = '/', cars = [] as any[] } = {}) {
    const store = configureStore({
        reducer: { auth: authReducer },
        preloadedState: {
            auth: {
                ...authReducer(undefined, { type: 'init' }),
                isAuthenticated: cars.length > 0,
                cars,
                activeCarId: cars[0]?.id ?? null,
            },
        },
    });
    router = createMemoryRouter(
        [
            { path: '/', element: <MainPage /> },
            { path: '*', element: null },
        ],
        { initialEntries: [path] },
    );
    render(
        <Provider store={store}>
            <RouterProvider router={router} />
        </Provider>
    );
}

const lastSearch = () => vi.mocked(fetchStations).mock.lastCall![0] as any;
const loaded = () => waitFor(() => expect(map.stationData.stations.length).toBeGreaterThan(0));

describe('map page: what the map shows', () => {
    beforeEach(() => {
        geo = {
            loc: null,
            loading: true,
            error: null,
            requestId: 0,
            request: vi.fn(async () => geo.loc),
        };
        localStorage.clear();
        vi.mocked(fetchStations).mockReset();
        vi.mocked(fetchStations).mockImplementation(async (params: any) => {
            const kind = params.kind === 'real' ? { source: { id: 1 }, status: 'UNKNOWN' } : {};
            return {
                ok: true,
                stations: [
                    station('a', params.lat + 0.01, params.lng, kind),
                    station('b', params.lat + 0.05, params.lng, {
                        ...kind,
                        connectors: [{ type: 'Type2', powerKW: 22, ports: 2, availablePorts: 1 }],
                    }),
                ],
            } as any;
        });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('shows the way to a station itself', async () => {
        setup();
        await loaded();
        await act(async () => map.mapActions.onRoute(map.stationData.stations[0]));
        expect(url()).toBe('/station/a/route');
    });

    // The page for the way may not be on the phone yet, and Google Maps can have the map.
    it('leaves that to Google Maps without a connection', async () => {
        setup();
        await loaded();
        const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
        const open = vi.spyOn(window, 'open').mockReturnValue(null);
        try {
            const [{ lat, lng }] = map.stationData.stations;
            await act(async () => map.mapActions.onRoute(map.stationData.stations[0]));
            expect(url()).not.toContain('/route');
            expect(open).toHaveBeenCalledWith(
                `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
                '_blank',
                'noopener,noreferrer',
            );
        } finally {
            online.mockRestore();
            open.mockRestore();
        }
    });

    const locate = (loc: { lat: number; lng: number }) =>
        setGeo({ loc, loading: false, requestId: geo.requestId + 1 });

    describe('while the server cannot be reached', () => {
        const kept = () => ({
            ok: true,
            stations: [station('a', JAKARTA.lat, JAKARTA.lng)],
            savedAt: Date.now() - 2 * 3_600_000,
        });
        const notice = /These were saved 2 hours ago/;

        it('says how old the stations are, and does not save them as new', async () => {
            vi.mocked(fetchStations).mockImplementation(async () => kept() as any);
            setup();
            await loaded();
            expect(screen.getByText(notice)).toBeInTheDocument();
            expect(localStorage.getItem('cf_real_stations_v1')).toBeNull();
        });

        it('looks again by itself until it can', async () => {
            vi.useFakeTimers();
            try {
                vi.mocked(fetchStations).mockImplementationOnce(async () => kept() as any);
                setup();
                await act(() => vi.advanceTimersByTimeAsync(0));
                await act(() => vi.advanceTimersByTimeAsync(29_000));
                expect(screen.getByText(notice)).toBeInTheDocument();
                expect(fetchStations).toHaveBeenCalledTimes(1);

                await act(() => vi.advanceTimersByTimeAsync(2_000));
                expect(screen.queryByText(notice)).not.toBeInTheDocument();
                await act(() => vi.advanceTimersByTimeAsync(120_000));
                expect(fetchStations).toHaveBeenCalledTimes(2);
            } finally {
                vi.useRealTimers();
            }
        });
    });

    it('does not show a distance while it does not know where the person is', async () => {
        setup();
        await loaded();
        expect(map.stationData.stations[0].distanceKm).toBeNull();

        locate(JAKARTA);
        await waitFor(() => expect(map.stationData.stations[0].distanceKm).toBeCloseTo(1.1, 1));
    });

    it('goes to the person once their location is known', async () => {
        setup();
        await loaded();
        expect(map.viewState.focusUserToken).toBe(0);
        const firstFit = map.viewState.fitToken;

        locate(BOGOR);
        expect(map.viewState.focusUserToken).toBeGreaterThan(0);
        await waitFor(() => expect(lastSearch()).toMatchObject(BOGOR));
        // ...and frames them together with the stations around them.
        await waitFor(() => expect(map.viewState.fitToken).toBeGreaterThan(firstFit));
        expect(map.stationData.bounds.minLat).toBeLessThanOrEqual(BOGOR.lat);
    });

    it('stays put once the person has taken hold of the map', async () => {
        setup();
        await loaded();
        act(() => map.viewState.onInteract());

        locate(BOGOR);
        expect(map.viewState.focusUserToken).toBe(0);
        expect(map.viewState.fitToken).toBeNull();
        // The list keeps matching the area on screen instead of jumping to Bogor.
        expect(lastSearch()).toMatchObject(JAKARTA);
    });

    it('searches the new area after a long move, but not after a small nudge', async () => {
        setup();
        await loaded();
        act(() => map.viewState.onInteract());
        const before = vi.mocked(fetchStations).mock.calls.length;

        act(() => map.viewState.onViewportChange(JAKARTA.lat + 0.01, JAKARTA.lng, 9, 12));
        expect(vi.mocked(fetchStations).mock.calls.length).toBe(before);

        act(() => map.viewState.onViewportChange(BOGOR.lat, BOGOR.lng, 9, 12));
        await waitFor(() => expect(lastSearch()).toMatchObject(BOGOR));
    });

    describe('coming back to the map', () => {
        it('remembers the area the person moved to', async () => {
            setup();
            await loaded();
            act(() => map.viewState.onInteract());
            act(() => map.viewState.onViewportChange(BOGOR.lat, BOGOR.lng, 9, 13));
            await waitFor(() => expect(url()).toContain('map=13/-6.5971/106.8060'));
        });

        // Otherwise someone who allows location a moment later and reloads would be
        // sent back to the default area instead of to where they are.
        it('does not remember an area the page picked by itself', async () => {
            setup();
            await loaded();
            act(() => map.viewState.onViewportChange(BOGOR.lat, BOGOR.lng, 9, 13));
            expect(url()).toBe('/');
        });

        it('keeps the area on screen when a station is picked in it', async () => {
            setup();
            await loaded();
            act(() => map.viewState.onViewportChange(-6.21, 106.82, 9, 12));
            act(() => map.stationData.onSelectStation('a'));
            await waitFor(() => expect(url()).toContain('station=a'));
            expect(url()).toContain('map=12/-6.2100/106.8200');
        });

        it('opens on the remembered area and searches there', async () => {
            setup({ path: '/?map=13/-6.5971/106.806' });
            await loaded();
            expect(map.viewState.initialView).toEqual({ ...BOGOR, zoom: 13 });
            expect(lastSearch()).toMatchObject(BOGOR);

            locate(JAKARTA);
            expect(map.viewState.focusUserToken).toBe(0);
            expect(lastSearch()).toMatchObject(BOGOR);
        });
    });

    describe('the location button', () => {
        it('brings the map back to the person', async () => {
            geo = { ...geo, loc: JAKARTA, loading: false, requestId: 1 };
            setup({ path: '/?map=13/-6.5971/106.806' });
            await loaded();
            await act(async () => map.viewState.onRequestLocation());

            expect(geo.request).toHaveBeenCalled();
            expect(map.viewState.focusUserToken).toBeGreaterThan(0);
            await waitFor(() => expect(lastSearch()).toMatchObject(JAKARTA));
            expect(url()).not.toContain('map=');
        });

        // The map was already on another city, and one press threw it all away: the area,
        // the station that was open and the results.
        it('stays where it is when the location cannot be read', async () => {
            setup({ path: '/?map=13/-6.5971/106.806&station=a' });
            await loaded();
            setGeo({ loading: false, requestId: 1 });
            await act(async () => map.viewState.onRequestLocation());

            expect(url()).toBe('/?map=13/-6.5971/106.806&station=a');
            expect(lastSearch()).toMatchObject(BOGOR);
        });

        it('goes there once the location is known', async () => {
            let found: (loc: object) => void = () => {};
            geo.request = vi.fn(() => new Promise((resolve) => (found = resolve)));
            setup({ path: '/?map=13/-6.5971/106.806&station=a' });
            await loaded();
            act(() => void map.viewState.onRequestLocation());
            expect(url()).toContain('station=a');

            locate(JAKARTA);
            await act(async () => found(JAKARTA));
            expect(url()).toBe('/');
            expect(map.viewState.focusUserToken).toBeGreaterThan(0);
            await waitFor(() => expect(lastSearch()).toMatchObject(JAKARTA));
        });

        it('says so when the location cannot be read', async () => {
            setup();
            await loaded();
            // Failing quietly in the background on page load is fine...
            setGeo({ loading: false, error: "We couldn't get your location.", requestId: 1 });
            expect(screen.queryByText(/location/i)).not.toBeInTheDocument();

            // ...but not after the person pressed the button and nothing happened.
            await act(async () => map.viewState.onRequestLocation());
            expect(await screen.findByText(/couldn't get your location/i)).toBeInTheDocument();
        });
    });

    describe('two kinds of stations', () => {
        const real = (id: string, patch = {}) =>
            station(id, JAKARTA.lat, JAKARTA.lng, {
                source: { id: 1 },
                status: 'UNKNOWN',
                connectors: [{ type: 'CCS2', powerKW: 120, ports: 2 }],
                ...patch,
            });
        const answer = (stations: object[]) =>
            vi.mocked(fetchStations).mockImplementation(async () => ({ ok: true, stations }) as any);
        const switchTo = (samples: boolean) => act(() => panel.filterActions.onSamplesChange(samples));

        it('looks for real ones, until somebody wants samples', async () => {
            setup();
            await loaded();
            expect(lastSearch().kind).toBe('real');
            expect(map.viewState.kind).toBe('real');
            expect(screen.queryByText(/do not exist/)).not.toBeInTheDocument();

            switchTo(true);
            await waitFor(() => expect(lastSearch().kind).toBe('sample'));
            expect(url()).toContain('samples=1');
            expect(map.viewState.kind).toBe('sample');
            expect(screen.getByText(/do not exist/)).toBeInTheDocument();

            fireEvent.click(screen.getByRole('button', { name: 'Real stations' }));
            await waitFor(() => expect(lastSearch().kind).toBe('real'));
            expect(url()).not.toContain('samples');
        });

        // A driver would take a sample for a place to go to.
        it('never shows one kind as the other while it loads', async () => {
            setup();
            await loaded();
            vi.mocked(fetchStations).mockImplementation(() => new Promise(() => {}));
            switchTo(true);
            expect(map.stationData.stations).toEqual([]);
            expect(panel.stationsState.loading).toBe(true);
        });

        it('does not take a slow answer about the one for the other', async () => {
            let slow = (_: unknown) => {};
            vi.mocked(fetchStations).mockImplementation(({ kind }: any) =>
                kind === 'sample'
                    ? new Promise((resolve) => (slow = resolve as never))
                    : (Promise.resolve({ ok: true, stations: [real('a')] }) as any)
            );
            setup({ path: '/?samples=1' });
            switchTo(false);
            await loaded();
            await act(async () => slow({ ok: true, stations: [station('sample', 1, 1)] }));
            expect(map.stationData.stations.map((s: any) => s.id)).toEqual(['a']);
        });

        // The message about the old list was over the map that was still empty.
        it('forgets how old the one was when the other is asked for', async () => {
            vi.mocked(fetchStations).mockResolvedValue({
                ok: true,
                stations: [real('a')],
                savedAt: Date.now() - 2 * 3_600_000,
            } as any);
            setup();
            await loaded();
            expect(screen.getByText(/saved 2 hours ago/)).toBeInTheDocument();
            vi.mocked(fetchStations).mockImplementation(() => new Promise(() => {}));
            switchTo(true);
            expect(screen.queryByText(/saved 2 hours ago/)).not.toBeInTheDocument();
        });

        // The button goes away with the notice, and the keyboard would start all over.
        it('puts the keyboard on the switch after leaving the samples', async () => {
            const switchRef = { focus: vi.fn() };
            setup({ path: '/?samples=1' });
            await loaded();
            panel.samplesRef.current = switchRef;
            fireEvent.click(screen.getByRole('button', { name: 'Real stations' }));
            expect(switchRef.focus).toHaveBeenCalled();
        });

        it('shows real ones whatever availability an old link asks for', async () => {
            answer([real('a')]);
            setup({ path: '/?status=AVAILABLE' });
            await loaded();
            expect(panel.filterValues.status).toBe('');
        });

        it('starts afresh when the kind changes', async () => {
            setup({ path: '/?samples=1&status=AVAILABLE&station=a&q=Station' });
            await loaded();
            switchTo(false);
            await waitFor(() => expect(url()).toBe('/?q=Station'));
        });

        it('does not fall back on samples without a connection', async () => {
            setup({ path: '/?samples=1' });
            await loaded();
            vi.mocked(fetchStations).mockImplementation(async () => ({ ok: false, stations: [], error: 'offline' }) as any);
            switchTo(false);
            await waitFor(() => expect(panel.stationsState.error).toBe('offline'));
            expect(map.stationData.stations).toEqual([]);
        });

        describe('while a car is charging at a sample', () => {
            const cars = [{ ...CAR, chargingStatus: 'CHARGING' }];
            beforeEach(() => {
                vi.mocked(fetchStations).mockImplementation(async (params: any) => ({
                    ok: true,
                    stations:
                        params.kind === 'real'
                            ? [real('a')]
                            : [station('b', 1, 1), station('c', 1, 1, { isChargingHere: true })],
                }) as any);
            });
            const line = /Your car is charging at Station c, a sample station/;

            // Only the map ever led there.
            it('leads back to it from the map of real ones', async () => {
                setup({ cars });
                await loaded();
                expect(await screen.findByText(line)).toBeInTheDocument();
                expect(screen.getByRole('link', { name: 'View' })).toHaveAttribute('href', '/station/c');
            });

            it('asks again when the server did not answer', async () => {
                vi.useFakeTimers();
                try {
                    let asked = 0;
                    vi.mocked(fetchStations).mockImplementation(async (params: any) => {
                        if (params.kind === 'real') return { ok: true, stations: [real('a')] } as any;
                        asked += 1;
                        return asked === 1
                            ? { ok: false, stations: [] }
                            : { ok: true, stations: [station('c', 1, 1, { isChargingHere: true })] };
                    });
                    setup({ cars });
                    await act(() => vi.advanceTimersByTimeAsync(1_000));
                    expect(screen.queryByText(line)).not.toBeInTheDocument();
                    await act(() => vi.advanceTimersByTimeAsync(30_000));
                    expect(screen.getByText(line)).toBeInTheDocument();
                } finally {
                    vi.useRealTimers();
                }
            });

            it('leaves it to the map of samples', async () => {
                setup({ cars, path: '/?samples=1' });
                await loaded();
                expect(screen.queryByText(line)).not.toBeInTheDocument();
            });

            it('does not ask when no car is', async () => {
                setup({ cars: [CAR] });
                await loaded();
                expect(vi.mocked(fetchStations).mock.calls.every(([params]) => params?.kind === 'real')).toBe(true);
            });
        });
    });

    describe('match my car', () => {
        it('is on for a driver with a car, without touching their own filters', async () => {
            setup({ cars: [CAR] });
            await loaded();
            expect(panel.filterValues.useCarFilter).toBe(true);
            expect([...panel.filterValues.connectorSet]).toEqual(['CCS2']);
            expect(map.stationData.stations.map((s: any) => s.id)).toEqual(['a']);
            // Before, the car's connector was copied into the address and stayed there.
            expect(url()).toBe('/');
        });

        it('has the server remember which car is used', async () => {
            vi.mocked(setActiveVehicleRequest).mockResolvedValue({ ok: true });
            setup({ cars: [CAR, { ...CAR, id: 'car-2', name: 'Leaf', connectorTypes: ['Type2'], minKW: 0 }] });
            await loaded();

            await act(async () => panel.carState.onSelectCar('car-2'));

            expect(setActiveVehicleRequest).toHaveBeenCalledWith({ vehicleId: 'car-2' });
            expect(map.stationData.stations.map((s: any) => s.id)).toEqual(['b']);
        });

        it('goes back to the car in use when the switch fails, and says so', async () => {
            vi.mocked(setActiveVehicleRequest).mockResolvedValue({ ok: false, error: 'Try again.' });
            setup({ cars: [CAR, { ...CAR, id: 'car-2', name: 'Leaf', connectorTypes: ['Type2'], minKW: 0 }] });
            await loaded();

            await act(async () => panel.carState.onSelectCar('car-2'));

            expect(screen.getByRole('alert')).toHaveTextContent('Try again.');
            expect(panel.carState.activeCarId).toBe('car-1');
        });

        it('leaves nothing behind when it is switched off', async () => {
            setup({ cars: [CAR] });
            await loaded();
            act(() => panel.filterActions.onToggleUseCarFilter(false));

            await waitFor(() => expect(panel.filterValues.useCarFilter).toBe(false));
            expect([...panel.filterValues.connectorSet]).toEqual([]);
            expect(panel.filterValues.minKW).toBe(0);
            expect(map.stationData.stations).toHaveLength(2);
        });
    });

    describe('a battery that is almost empty', () => {
        it('has a window of its own, which looks again where the person is', async () => {
            setup({ cars: [{ ...CAR, batteryPercent: 80 }] });
            locate(JAKARTA);
            await loaded();
            geo.request.mockClear();

            fireEvent.click(screen.getByRole('button', { name: /Battery almost empty\?/ }));
            expect(await screen.findByRole('dialog', { name: 'Battery almost empty' })).toBeInTheDocument();
            expect(geo.request).toHaveBeenCalledTimes(1);
            expect(await screen.findByRole('region', { name: 'Closest' })).toHaveTextContent('Station a');

            fireEvent.click(screen.getByRole('button', { name: 'Close' }));
            await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        });

        it('says itself how old the stations are, without the message of the map on top', async () => {
            vi.mocked(fetchStations).mockResolvedValue({
                ok: true,
                stations: [station('a', JAKARTA.lat, JAKARTA.lng)],
                savedAt: Date.now() - 3 * 3_600_000,
            } as any);
            setup();
            locate(JAKARTA);
            expect(await screen.findByText(/latest stations.*3 hours ago/i)).toBeInTheDocument();
            fireEvent.click(screen.getByRole('button', { name: /Battery almost empty\?/ }));
            expect(await screen.findByRole('alert')).toHaveTextContent('This list was saved 3 hours ago');
            expect(screen.queryByText(/latest stations/i)).not.toBeInTheDocument();
        });

        it('is mentioned with what is left when it is known', async () => {
            setup({ cars: [{ ...CAR, batteryPercent: 12.4 }] });
            await loaded();
            expect(screen.getByRole('button', { name: /Battery at 12%/ })).toBeInTheDocument();
        });
    });

    describe('on a phone', () => {
        beforeEach(() => {
            vi.stubGlobal('matchMedia', (query: string) => ({
                matches: false,
                media: query,
                addEventListener: () => {},
                removeEventListener: () => {},
                addListener: () => {},
                removeListener: () => {},
            }));
        });

        // The filter drawer used to open by itself and cover the map on every visit.
        it('shows the map first, with nothing on top of it', async () => {
            setup();
            await loaded();
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
            expect(screen.queryByTestId('filters-panel')).not.toBeInTheDocument();
        });

        it('lists the stations in a sheet and closes it once one is picked', async () => {
            setup();
            await loaded();
            fireEvent.click(screen.getByRole('button', { name: /2 stations within 20 km/i }));
            fireEvent.click(await screen.findByRole('button', { name: 'Open Station a' }));

            await waitFor(() => expect(map.stationData.selectedId).toBe('a'));
            await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        });

        it('changes the kind of stations above the map, and explains the colours there', async () => {
            setup();
            await loaded();
            expect(screen.queryByRole('button', { name: 'Busy' })).not.toBeInTheDocument();
            expect(screen.getByText('Reported as not working')).toBeInTheDocument();

            fireEvent.click(screen.getByRole('button', { name: 'Sample stations' }));
            await waitFor(() => expect(url()).toContain('samples=1'));
            expect(screen.getByRole('button', { name: 'Busy' })).toBeInTheDocument();
            expect(screen.queryByText('Reported as not working')).not.toBeInTheDocument();
            expect(screen.getByText(/do not exist/)).toBeInTheDocument();
        });

        // It lay over it, and without that a sample looks like a place to go to.
        it('says that the stations are old below the note about samples, not on top', async () => {
            vi.mocked(fetchStations).mockResolvedValue({
                ok: true,
                stations: [station('a', JAKARTA.lat, JAKARTA.lng)],
                savedAt: Date.now() - 2 * 3_600_000,
            } as any);
            setup({ path: '/?samples=1' });
            await loaded();
            const old = screen.getByText(/These were saved 2 hours ago/);
            expect(old.closest('.MuiSnackbar-root')).toBeNull();
            expect(screen.getByText(/do not exist/).compareDocumentPosition(old)).toBe(
                Node.DOCUMENT_POSITION_FOLLOWING
            );
        });

        it('puts the keyboard on the chip after leaving the samples', async () => {
            setup({ path: '/?samples=1' });
            await loaded();
            fireEvent.click(screen.getByRole('button', { name: 'Real stations' }));
            expect(screen.getByRole('button', { name: 'Sample stations' })).toHaveFocus();
        });

        it('filters from the chips above the map', async () => {
            setup({ path: '/?samples=1' });
            await loaded();
            fireEvent.click(screen.getByRole('button', { name: 'Busy' }));
            await waitFor(() => expect(url()).toContain('status=BUSY'));
            expect(await screen.findByText('No stations match your filters.')).toBeInTheDocument();

            fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
            await waitFor(() => expect(url()).not.toContain('status'));
        });

        const lowBatteryChip = () => screen.queryByRole('button', { name: /Battery at 12%, what can I reach/ });

        it('brings up a battery that is almost empty above the map', async () => {
            setup({ cars: [{ ...CAR, batteryPercent: 12 }] });
            locate(JAKARTA);
            await loaded();
            fireEvent.click(lowBatteryChip()!);
            expect(await screen.findByRole('dialog', { name: 'Battery almost empty' })).toBeInTheDocument();
        });

        it.each([
            ['enough', { batteryPercent: 21 }],
            ['not known', { batteryPercent: null }],
            ['being charged', { batteryPercent: 12, chargingStatus: 'CHARGING' }],
        ])('does not when it is %s, but the list still leads there', async (_, patch) => {
            setup({ cars: [{ ...CAR, ...patch }] });
            await loaded();
            expect(lowBatteryChip()).not.toBeInTheDocument();
            fireEvent.click(screen.getByRole('button', { name: /within 20 km/ }));
            expect(await screen.findByRole('button', { name: /Battery almost empty\?/ })).toBeInTheDocument();
        });

        it('opens the filter sheet and says how many stations it leaves', async () => {
            setup();
            await loaded();
            fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));
            fireEvent.click(await screen.findByRole('button', { name: 'Show 2 stations' }));
            await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        });
    });
});
