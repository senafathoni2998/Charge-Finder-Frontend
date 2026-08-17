import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import StationDetailPage from '../index';
import appReducer from '../../../features/app/appSlice';
import authReducer from '../../../features/auth/authSlice';
import type { Station } from '../types';

const mockNavigate = vi.fn();
const mockUseParams = vi.fn();
const mockUseLocation = vi.fn(() => ({
    pathname: '/stations/station-1',
    search: '',
    hash: '',
}));

vi.mock('react-router', async () => {
    const actual = await vi.importActual<typeof import('react-router')>('react-router');
    return {
        ...actual,
        useNavigate: () => mockNavigate,
        useLocation: () => mockUseLocation(),
        useParams: () => mockUseParams(),
    };
});

const mockFetchStations = vi.fn();
const mockFetchStationById = vi.fn();
vi.mock('../../../api/stations', () => ({
    fetchStations: (...args: any[]) => mockFetchStations(...args),
    fetchStationById: (...args: any[]) => mockFetchStationById(...args),
}));

const mockStartChargingSession = vi.fn();
const mockCancelChargingSession = vi.fn();
const mockCompleteChargingSession = vi.fn();
vi.mock('../../../api/charging', () => ({
    startChargingSession: (...args: any[]) => mockStartChargingSession(...args),
    cancelChargingSession: (...args: any[]) => mockCancelChargingSession(...args),
    completeChargingSession: (...args: any[]) => mockCompleteChargingSession(...args),
}));

const mockRequestChargingTicket = vi.fn();
const mockFetchActiveTicketForStation = vi.fn();
const mockFetchTicketQuote = vi.fn();
vi.mock('../../../api/tickets', () => ({
    requestChargingTicket: (...args: any[]) => mockRequestChargingTicket(...args),
    fetchActiveTicketForStation: (...args: any[]) => mockFetchActiveTicketForStation(...args),
    fetchTicketQuote: (...args: any[]) => mockFetchTicketQuote(...args),
}));

vi.mock('../../../hooks/geolocation-hook', () => ({
    useGeoLocation: () => ({
        loc: { lat: -6.2, lng: 106.8167 },
        loading: false,
        requestId: 1,
        request: vi.fn(),
    }),
}));

const mockHaversineKm = vi.fn(() => 7.4);
vi.mock('../../../utils/distance', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../../../utils/distance')>();
    return {
        ...actual,
        haversineKm: (...args: any[]) => mockHaversineKm(...args),
    };
});

const mockCheckSessionStatus = vi.fn(() => ({ status: 'valid', message: null }));
vi.mock('../../../utils/session', () => ({
    checkSessionStatus: (...args: any[]) => mockCheckSessionStatus(...args),
}));

const mockClearAuthStorage = vi.fn();
const mockPersistCarsToStorage = vi.fn();
vi.mock('../../Profile/profileStorage', () => ({
    clearAuthStorage: (...args: any[]) => mockClearAuthStorage(...args),
    persistCarsToStorage: (...args: any[]) => mockPersistCarsToStorage(...args),
}));

// Mirrors the real component's props.
vi.mock('../components/StationOverviewSection', () => ({
    default: ({ station }: any) => (
        <div data-testid="station-overview">
            <div>{station?.name ?? 'No station'}</div>
        </div>
    ),
}));

vi.mock('../components/ConnectorsSection', () => ({
    default: () => <div data-testid="connectors-section">Connectors</div>,
}));

vi.mock('../components/AmenitiesSection', () => ({
    default: () => <div data-testid="amenities-section">Amenities</div>,
}));

vi.mock('../components/ActionsCard', () => ({
    default: ({ onChargingAction, onOpenMaps, onCheckIn }: any) => (
        <div data-testid="actions-card">
            <button onClick={onChargingAction}>Charging action</button>
            <button onClick={onOpenMaps}>Open maps</button>
            {onCheckIn ? (
                <button onClick={onCheckIn}>Report what you found</button>
            ) : null}
        </div>
    ),
}));

vi.mock('../components/PricingSection', () => ({
    default: ({ onPaymentOpen, paymentActionLabel, statusLoading }: any) => (
        <div data-testid="pricing-section" data-status-loading={String(!!statusLoading)}>
            <div>{paymentActionLabel}</div>
            <button onClick={onPaymentOpen}>Open payment</button>
        </div>
    ),
}));

vi.mock('../components/CoordinatesSection', () => ({
    default: () => <div data-testid="coordinates-section">Coordinates</div>,
}));

vi.mock('../components/PaymentDialog', () => ({
    default: ({ dialogState }: any) =>
        dialogState?.open ? (
            <div data-testid="payment-dialog">
                <button onClick={dialogState.onClose}>Close payment</button>
            </div>
        ) : null,
}));

vi.mock('../components/ChargingDialog', () => ({
    default: ({ dialogState }: any) =>
        dialogState?.open ? (
            <div data-testid="charging-dialog">
                <button onClick={dialogState.onClose}>Close charging</button>
            </div>
        ) : null,
}));

vi.mock('../components/StartChargingDialog', () => ({
    default: ({ open, onClose }: any) =>
        open ? (
            <div data-testid="start-charging-dialog">
                <button onClick={onClose}>Close start charging</button>
            </div>
        ) : null,
}));

vi.mock('../components/ShareDialog', () => ({
    default: ({ open, onClose }: any) =>
        open ? (
            <div data-testid="share-dialog">
                <button onClick={onClose}>Close share</button>
            </div>
        ) : null,
}));

const mockStation: Station = {
    id: 'station-1',
    name: 'Test Station',
    lat: 40.7128,
    lng: -74.006,
    address: '123 Test St',
    status: 'AVAILABLE',
    lastUpdatedISO: '2024-01-01T00:00:00Z',
    connectors: [{ type: 'CCS2', powerKW: 50, ports: 2, availablePorts: 1 }],
    photos: [],
    pricing: {
        currency: 'USD',
        perKwh: 0.3,
    },
    amenities: ['Cafe'],
};

const sockets: MockWebSocket[] = [];

class MockWebSocket {
    url: string;
    onmessage: ((event: MessageEvent) => void) | null = null;
    onerror: (() => void) | null = null;
    onclose: (() => void) | null = null;
    close = vi.fn();

    constructor(url: string) {
        this.url = url;
        sockets.push(this);
    }
}

const emit = (payload: Record<string, unknown>) => {
    const socket = sockets[sockets.length - 1];
    expect(socket).toBeDefined();
    act(() => {
        socket.onmessage?.({ data: JSON.stringify(payload) } as MessageEvent);
    });
};

const baseAuthState = {
    isAuthenticated: true,
    email: 'test@example.com',
    userId: 'user-1',
    name: 'Test User',
    region: 'Test Region',
    role: null,
    cars: [],
    activeCarId: null,
};

const createTestStore = (authOverrides: Partial<typeof baseAuthState> = {}) =>
    configureStore({
        reducer: {
            app: appReducer,
            auth: authReducer,
        },
        preloadedState: {
            app: {
                isSidebarOpen: false,
                isMdMode: false,
            },
            auth: {
                ...baseAuthState,
                ...authOverrides,
            },
        },
    });

const renderPage = (store: ReturnType<typeof createTestStore>) =>
    render(
        <Provider store={store}>
            <MemoryRouter>
                <StationDetailPage />
            </MemoryRouter>
        </Provider>
    );

let originalWebSocket: typeof WebSocket | undefined;

describe('StationDetailPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        sockets.length = 0;
        originalWebSocket = globalThis.WebSocket;
        globalThis.WebSocket = MockWebSocket as any;
        mockUseParams.mockReturnValue({ id: 'station-1' });
        mockUseLocation.mockReturnValue({
            pathname: '/stations/station-1',
            search: '',
            hash: '',
        });
        mockFetchStations.mockResolvedValue({ ok: true, stations: [mockStation] });
        mockFetchStationById.mockResolvedValue({ ok: true, station: mockStation });
        mockFetchActiveTicketForStation.mockResolvedValue({ ok: true, ticket: null });
        mockFetchTicketQuote.mockResolvedValue({
            ok: true,
            quote: {
                amountIdr: 6000,
                currency: 'IDR',
                exponent: 0,
                pricePerKwhIdr: 300,
                ticketKwh: 20,
                chargingSpeed: 'NORMAL',
                tier: 'base',
            },
        });
        mockRequestChargingTicket.mockResolvedValue({ ok: true, ticket: null });
        mockStartChargingSession.mockResolvedValue({ ok: true, ticket: null });
        mockCancelChargingSession.mockResolvedValue({ ok: true, ticket: null });
        mockCompleteChargingSession.mockResolvedValue({ ok: true, ticket: null });
        mockCheckSessionStatus.mockReturnValue({ status: 'valid', message: null });
    });

    afterEach(() => {
        globalThis.WebSocket = originalWebSocket as any;
    });

    it('shows unavailable state when station id is missing', async () => {
        mockUseParams.mockReturnValue({ id: undefined });

        const store = createTestStore({ isAuthenticated: false });
        renderPage(store);

        await waitFor(() => {
            expect(screen.getByText('Station unavailable')).toBeInTheDocument();
        });
        expect(screen.getByText('Station ID is missing.')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Back to map' }));
        expect(mockNavigate).toHaveBeenCalledWith('/');
    });

    it('renders sections after station load', async () => {
        const store = createTestStore({ isAuthenticated: false });
        renderPage(store);

        await waitFor(() => {
            expect(screen.getByTestId('station-overview')).toBeInTheDocument();
        });
        expect(screen.getByText('Test Station')).toBeInTheDocument();
        expect(screen.getByTestId('connectors-section')).toBeInTheDocument();
        expect(screen.getByTestId('amenities-section')).toBeInTheDocument();
        expect(screen.getByTestId('actions-card')).toBeInTheDocument();
        expect(screen.getByTestId('pricing-section')).toBeInTheDocument();
        expect(screen.getByTestId('coordinates-section')).toBeInTheDocument();
    });

    it('reveals the action/pricing buttons after the loading cap when the ticket fetch hangs', async () => {
        vi.useFakeTimers();
        try {
            // Simulate a slow/unreachable /active-ticket endpoint (never resolves).
            mockFetchActiveTicketForStation.mockReturnValue(new Promise(() => {}));
            const store = createTestStore({ isAuthenticated: true });
            renderPage(store);

            // Let the station load so the ticket effect starts (loading + cap timer).
            await act(async () => {
                await vi.advanceTimersByTimeAsync(0);
            });
            expect(screen.getByTestId('pricing-section')).toHaveAttribute(
                'data-status-loading',
                'true'
            );

            // The cap must reveal the buttons even though the fetch never settled.
            await act(async () => {
                await vi.advanceTimersByTimeAsync(5000);
            });
            expect(screen.getByTestId('pricing-section')).toHaveAttribute(
                'data-status-loading',
                'false'
            );
        } finally {
            vi.useRealTimers();
        }
    });

    // Phase 0 withdrew the report control because submitReport discarded the
    // note. It is back as a check-in that reaches a real endpoint, so the stub
    // now asserts the trigger EXISTS rather than that it is absent.
    it('offers a way to report what the driver found', async () => {
        renderPage(createTestStore());

        await waitFor(() => {
            expect(screen.getByTestId('station-overview')).toBeInTheDocument();
        });

        expect(
            screen.getByRole('button', { name: 'Report what you found' })
        ).toBeInTheDocument();
    });

    // A check-in is attributed to an account — both for the per-user cooldown and
    // so a single person cannot flood a station's score anonymously.
    it('does not offer the check-in to a signed-out visitor', async () => {
        renderPage(createTestStore({ isAuthenticated: false }));

        await waitFor(() => {
            expect(screen.getByTestId('station-overview')).toBeInTheDocument();
        });

        expect(
            screen.queryByRole('button', { name: 'Report what you found' })
        ).not.toBeInTheDocument();
    });

    it('opens payment dialog for authenticated users', async () => {
        const store = createTestStore({ isAuthenticated: true });
        renderPage(store);

        await waitFor(() => {
            expect(screen.getByTestId('pricing-section')).toBeInTheDocument();
        });

        fireEvent.click(screen.getByText('Open payment'));
        await waitFor(() => {
            expect(screen.getByTestId('payment-dialog')).toBeInTheDocument();
        });
    });

    it('redirects to login when payment action is used while signed out', async () => {
        const store = createTestStore({ isAuthenticated: false });
        renderPage(store);

        await waitFor(() => {
            expect(screen.getByTestId('pricing-section')).toBeInTheDocument();
        });

        fireEvent.click(screen.getByText('Open payment'));
        expect(mockNavigate).toHaveBeenCalledWith('/login?next=%2Fstations%2Fstation-1');
        expect(screen.queryByTestId('payment-dialog')).not.toBeInTheDocument();
    });

    it('opens start charging dialog when charging action is triggered', async () => {
        const store = createTestStore({ isAuthenticated: true });
        renderPage(store);

        await waitFor(() => {
            expect(screen.getByTestId('actions-card')).toBeInTheDocument();
        });

        fireEvent.click(screen.getByText('Charging action'));
        expect(screen.getByTestId('start-charging-dialog')).toBeInTheDocument();
    });

    // --- charging-progress WebSocket payload handling ---

    it('opens the charging dialog on a "started" WebSocket payload', async () => {
        const store = createTestStore({ isAuthenticated: true });
        renderPage(store);
        await waitFor(() => {
            expect(screen.getByTestId('actions-card')).toBeInTheDocument();
        });

        expect(screen.queryByTestId('charging-dialog')).not.toBeInTheDocument();
        emit({ type: 'started' });

        await waitFor(() => {
            expect(screen.getByTestId('charging-dialog')).toBeInTheDocument();
        });
    });

    it('completes the session on a progress>=100 WebSocket payload', async () => {
        const store = createTestStore({ isAuthenticated: true });
        renderPage(store);
        await waitFor(() => {
            expect(screen.getByTestId('actions-card')).toBeInTheDocument();
        });

        emit({ type: 'progress', progressPercent: 100 });

        await waitFor(() => {
            expect(mockCompleteChargingSession).toHaveBeenCalledWith({
                stationId: 'station-1',
            });
        });
    });

    // The socket had onerror but no onclose, so a tab suspension, a 4G/Wi-Fi
    // handoff or a backend redeploy left it dead while the UI kept displaying the
    // last progress value as though it were live. The server now closes with 1012
    // Service Restart on deploy, which makes a client-side retry the other half of
    // that contract.
    it('reopens the charging socket after an unexpected close', async () => {
        renderPage(createTestStore());
        await waitFor(() => expect(sockets.length).toBe(1));

        vi.useFakeTimers();
        try {
            act(() => {
                sockets[0].onclose?.();
            });
            act(() => {
                vi.advanceTimersByTime(30_000);
            });
            expect(sockets.length).toBeGreaterThan(1);
            // A reopened socket receives a fresh `initial` frame from the server,
            // so reconnecting is also how state is reconciled across the gap.
            expect(sockets[sockets.length - 1].url).toBe(sockets[0].url);
        } finally {
            vi.useRealTimers();
        }
    });

    it('stops retrying once the page unmounts', async () => {
        const { unmount } = renderPage(createTestStore());
        await waitFor(() => expect(sockets.length).toBe(1));

        vi.useFakeTimers();
        try {
            act(() => {
                sockets[0].onclose?.();
            });
            unmount();
            const countAtUnmount = sockets.length;
            act(() => {
                vi.advanceTimersByTime(120_000);
            });
            expect(sockets.length).toBe(countAtUnmount);
        } finally {
            vi.useRealTimers();
        }
    });

    it('ignores malformed WebSocket payloads without crashing', async () => {
        const store = createTestStore({ isAuthenticated: true });
        renderPage(store);
        await waitFor(() => {
            expect(screen.getByTestId('actions-card')).toBeInTheDocument();
        });

        const socket = sockets[sockets.length - 1];
        act(() => {
            socket.onmessage?.({ data: 'not-json{' } as MessageEvent);
        });

        expect(screen.getByTestId('station-overview')).toBeInTheDocument();
        expect(mockCompleteChargingSession).not.toHaveBeenCalled();
    });
});
