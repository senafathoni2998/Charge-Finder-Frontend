import { afterEach, describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import MapPanel, {
    type MapPanelActions,
    type MapPanelStationData,
    type MapPanelViewState,
} from '../MapPanel';
import type { StationWithDistance, StationBounds } from '../../types';

const mockStations: StationWithDistance[] = [
    {
        id: 'station-1',
        name: 'Test Station 1',
        address: '123 Test St',
        lat: 40.7128,
        lng: -74.006,
        status: 'AVAILABLE',
        isChargingHere: false,
        connectors: [{ type: 'CCS2', powerKW: 150, ports: 1, availablePorts: 1 }],
        photos: [],
        pricing: { currency: 'IDR', perKwh: 2500 },
        amenities: [],
        distanceKm: 5.5,
        lastUpdatedISO: new Date().toISOString(),
    },
];

const mockBounds: StationBounds = {
    minLat: 40.7,
    maxLat: 40.8,
    minLng: -74.1,
    maxLng: -73.9,
    latSpan: 0.1,
    lngSpan: 0.2,
};

const mockUserLoc = { lat: 40.7128, lng: -74.006 };

// Mock MapCanvas component
vi.mock('../../../components/Map/MapCanvas', () => {
    return {
        __esModule: true,
        default: ({ stations, selectedId, onSelect, userLoc }: any) => (
            <div data-testid="map-canvas">
                <div>Stations: {stations.length}</div>
                <div>Selected: {selectedId || 'none'}</div>
                <div>UserLoc: {userLoc ? `${userLoc.lat},${userLoc.lng}` : 'null'}</div>
                <button onClick={() => onSelect(stations[0]?.id)}>Select Station</button>
            </div>
        ),
    };
});

// Mock SelectedStationCard component
vi.mock('../SelectedStationCard', () => ({
    default: ({ station, onViewDetails, onOpenMaps }: any) => (
        <div data-testid="selected-station-card">
            <div>{station.name}</div>
            <button onClick={onViewDetails}>View Details</button>
            <button onClick={onOpenMaps}>Open Maps</button>
        </div>
    ),
}));

describe('MapPanel', () => {
    const createStationData = (
        overrides?: Partial<MapPanelStationData>
    ): MapPanelStationData => ({
        stations: mockStations,
        bounds: mockBounds,
        selectedId: null,
        selectedStation: null,
        onSelectStation: vi.fn(),
        onClearSelection: vi.fn(),
        ...overrides,
    });

    const createMapActions = (overrides?: Partial<MapPanelActions>): MapPanelActions => ({
        onViewDetails: vi.fn(),
        onOpenMaps: vi.fn(),
        ...overrides,
    });

    const createViewState = (overrides?: Partial<MapPanelViewState>): MapPanelViewState => ({
        kind: 'real',
        isMdUp: true,
        onRequestLocation: vi.fn(),
        locationLoading: false,
        userLoc: mockUserLoc,
        initialView: null,
        fitToken: 0,
        focusUserToken: 0,
        onInteract: vi.fn(),
        onViewportChange: vi.fn(),
        ...overrides,
    });

    it('should render map canvas', () => {
        const onSelectStation = vi.fn();
        const { container } = render(
            <MapPanel
                stationData={createStationData({ onSelectStation })}
                mapActions={createMapActions()}
                viewState={createViewState()}
            />
        );

        expect(container.querySelector('.leaflet-container')).toBeInTheDocument();
    });

    it('should render location button', () => {
        const onRequestLocation = vi.fn();

        render(
            <MapPanel
                stationData={createStationData()}
                mapActions={createMapActions()}
                viewState={createViewState({ onRequestLocation })}
            />
        );

        const locationButton = screen.getByLabelText('Use my location');
        expect(locationButton).toBeInTheDocument();
    });

    it('should call onRequestLocation when location button is clicked', () => {
        const onRequestLocation = vi.fn();

        render(
            <MapPanel
                stationData={createStationData()}
                mapActions={createMapActions()}
                viewState={createViewState({ onRequestLocation })}
            />
        );

        const locationButton = screen.getByLabelText('Use my location');
        fireEvent.click(locationButton);

        expect(onRequestLocation).toHaveBeenCalledTimes(1);
    });

    it('should disable location button when loading', () => {
        const onRequestLocation = vi.fn();

        render(
            <MapPanel
                stationData={createStationData()}
                mapActions={createMapActions()}
                viewState={createViewState({ onRequestLocation, locationLoading: true })}
            />
        );

        const locationButton = screen.getByLabelText('Use my location');
        expect(locationButton).toBeDisabled();
    });

    it('should render selected station card when station is selected', () => {
        const selectedStation: StationWithDistance = {
            ...mockStations[0],
        };

        render(
            <MapPanel
                stationData={createStationData({
                    selectedId: 'station-1',
                    selectedStation,
                })}
                mapActions={createMapActions()}
                viewState={createViewState()}
            />
        );

        expect(screen.getByTestId('selected-station-card')).toBeInTheDocument();
        expect(screen.getByText('Test Station 1')).toBeInTheDocument();
    });

    it('should not render selected station card when no station is selected', () => {
        render(
            <MapPanel
                stationData={createStationData()}
                mapActions={createMapActions()}
                viewState={createViewState()}
            />
        );

        expect(screen.queryByTestId('selected-station-card')).not.toBeInTheDocument();
    });

    it('should call onViewDetails with station id when View Details is clicked', () => {
        const onViewDetails = vi.fn();
        const selectedStation: StationWithDistance = {
            ...mockStations[0],
        };

        render(
            <MapPanel
                stationData={createStationData({
                    selectedId: 'station-1',
                    selectedStation,
                })}
                mapActions={createMapActions({ onViewDetails })}
                viewState={createViewState()}
            />
        );

        const viewDetailsButton = screen.getByText('View Details');
        fireEvent.click(viewDetailsButton);

        expect(onViewDetails).toHaveBeenCalledWith('station-1');
    });

    it('should call onOpenMaps with station when Open Maps is clicked', () => {
        const onOpenMaps = vi.fn();
        const selectedStation: StationWithDistance = {
            ...mockStations[0],
        };

        render(
            <MapPanel
                stationData={createStationData({
                    selectedId: 'station-1',
                    selectedStation,
                })}
                mapActions={createMapActions({ onOpenMaps })}
                viewState={createViewState()}
            />
        );

        const openMapsButton = screen.getByText('Open Maps');
        fireEvent.click(openMapsButton);

        expect(onOpenMaps).toHaveBeenCalledWith(selectedStation);
    });

    it('should handle empty stations array', () => {
        const { container } = render(
            <MapPanel
                stationData={createStationData({
                    stations: [],
                    selectedStation: null,
                })}
                mapActions={createMapActions()}
                viewState={createViewState({ isMdUp: false })}
            />
        );

        // Component should render without crashing even with empty stations
        expect(container.firstChild).toBeInTheDocument();
    });

    it('shows the summary at the bottom until a station takes its place', () => {
        const props = {
            mapActions: createMapActions(),
            viewState: createViewState({ isMdUp: false }),
            summary: <p>4 stations within 20 km</p>,
        };
        const { rerender } = render(<MapPanel {...props} stationData={createStationData()} />);
        expect(screen.getByText('4 stations within 20 km')).toBeInTheDocument();

        rerender(
            <MapPanel
                {...props}
                stationData={createStationData({
                    selectedId: 'station-1',
                    selectedStation: mockStations[0],
                })}
            />
        );
        expect(screen.queryByText('4 stations within 20 km')).not.toBeInTheDocument();
    });

    // The notice above the samples lay over them.
    describe('the zoom buttons of a phone', () => {
        afterEach(() => {
            vi.unstubAllGlobals();
            vi.restoreAllMocks();
        });

        it('are below everything that floats over the top of the map', () => {
            vi.stubGlobal(
                'ResizeObserver',
                class {
                    constructor(private measure: () => void) {}
                    observe() {
                        this.measure();
                    }
                    disconnect() {}
                }
            );
            vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(189);
            const { container } = render(
                <MapPanel
                    stationData={createStationData()}
                    mapActions={createMapActions()}
                    viewState={createViewState({ isMdUp: false })}
                    search={<p>Search, filters and a notice</p>}
                />
            );
            const corner = container.querySelector('.leaflet-top')!;
            expect(getComputedStyle(corner).top).toBe('189px');
        });
    });

    it('says whose data the real stations are', () => {
        const credits = (kind: 'real' | 'sample') => {
            const { container, unmount } = render(
                <MapPanel
                    stationData={createStationData()}
                    mapActions={createMapActions()}
                    viewState={createViewState({ kind })}
                />
            );
            const text = container.querySelector('.leaflet-control-attribution')!.textContent;
            unmount();
            return text;
        };
        expect(credits('real')).toContain('Stations: Open Charge Map (CC BY 4.0), adapted');
        expect(credits('sample')).not.toContain('Open Charge Map');
    });

    // The licence of the data asks for its name, and on a phone the button lay over it.
    it.each([
        ['the two lines of credits for real stations on a phone', 'real', false, '27px'],
        ['the one line for samples', 'sample', false, '10px'],
        ['the one line on a laptop', 'real', true, '10px'],
    ] as const)('keeps the location button above %s', (_, kind, isMdUp, room) => {
        render(
            <MapPanel
                stationData={createStationData()}
                mapActions={createMapActions()}
                viewState={createViewState({ kind, isMdUp })}
            />
        );
        expect(getComputedStyle(screen.getByLabelText('Use my location')).marginBottom).toBe(room);
    });

    it('reports when the person takes hold of the map', () => {
        const onInteract = vi.fn();
        const { container } = render(
            <MapPanel
                stationData={createStationData()}
                mapActions={createMapActions()}
                viewState={createViewState({ onInteract })}
            />
        );
        // Pressing the location button is asking the page to move the map, not moving it.
        fireEvent.pointerDown(screen.getByLabelText('Use my location'));
        expect(onInteract).not.toHaveBeenCalled();

        fireEvent.pointerDown(container.querySelector('.leaflet-container')!);
        expect(onInteract).toHaveBeenCalled();
    });
});
