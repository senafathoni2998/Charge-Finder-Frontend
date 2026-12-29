import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import FiltersPanel, {
    type FiltersPanelActions,
    type FiltersPanelAuthState,
    type FiltersPanelCarState,
    type FiltersPanelValues,
} from '../FiltersPanel';
import type { StationWithDistance, FilterStatus } from '../../types';
import type { UserCar } from '../../../../features/auth/authSlice';
import type { ConnectorType } from '../../../../models/model';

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

const mockCars: UserCar[] = [
    { id: 'car-1', name: 'Tesla Model 3', connectorTypes: ['CCS2'], minKW: 50, batteryCapacity: 75 },
    { id: 'car-2', name: 'Nissan Leaf', connectorTypes: ['CHAdeMO'], minKW: 30, batteryCapacity: 40 },
];

// Mock StationsList component
vi.mock('../StationsList', () => ({
    default: ({ stations, selectedId, onFocusStation }: any) => (
        <div data-testid="stations-list-mock">
            <div>Count: {stations.length}</div>
            <div>Selected: {selectedId || 'none'}</div>
        </div>
    ),
}));

// The filters start folded away so the stations are visible without scrolling.
const openFilters = () => fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));

describe('FiltersPanel', () => {
    const createFilterValues = (overrides?: Partial<FiltersPanelValues>): FiltersPanelValues => ({
        query: '',
        status: '' as FilterStatus,
        connectorSet: new Set<ConnectorType>(),
        minKW: 0,
        radiusKm: 5,
        useCarFilter: false,
        samples: false,
        ...overrides,
    });

    const createFilterActions = (overrides?: Partial<FiltersPanelActions>): FiltersPanelActions => ({
        onQueryChange: vi.fn(),
        onStatusChange: vi.fn(),
        onToggleConnector: vi.fn(),
        onMinKWChange: vi.fn(),
        onRadiusKmChange: vi.fn(),
        onToggleUseCarFilter: vi.fn(),
        onSamplesChange: vi.fn(),
        ...overrides,
    });

    const createAuthState = (overrides?: Partial<FiltersPanelAuthState>): FiltersPanelAuthState => ({
        isAuthenticated: false,
        onLogin: vi.fn(),
        onAddCar: vi.fn(),
        ...overrides,
    });

    const createCarState = (overrides?: Partial<FiltersPanelCarState>): FiltersPanelCarState => ({
        activeCarId: null,
        activeCar: null,
        cars: [],
        onSelectCar: vi.fn(),
        ...overrides,
    });

    const defaultProps = {
        filterValues: createFilterValues(),
        filterActions: createFilterActions(),
        authState: createAuthState(),
        carState: createCarState(),
        stations: mockStations,
        selectedId: null,
        onFocusStation: vi.fn(),
    };

    it('should render search input', () => {
        render(<FiltersPanel {...defaultProps} />);
        expect(screen.getByPlaceholderText(/Station name or address/)).toBeInTheDocument();
    });

    it('should call onQueryChange when search input changes', () => {
        const onQueryChange = vi.fn();
        render(
            <FiltersPanel
                {...defaultProps}
                filterActions={createFilterActions({ onQueryChange })}
            />
        );

        const searchInput = screen.getByPlaceholderText(/Station name or address/);
        fireEvent.change(searchInput, { target: { value: 'test query' } });

        expect(onQueryChange).toHaveBeenCalledWith('test query');
    });

    it('has room for a notice right above the stations', () => {
        render(<FiltersPanel {...defaultProps} notice={<p>Read this first</p>} />);
        const notice = screen.getByText('Read this first');
        expect(notice.compareDocumentPosition(screen.getByTestId('stations-list-mock'))).toBe(
            Node.DOCUMENT_POSITION_FOLLOWING,
        );
        expect(notice.compareDocumentPosition(screen.getByText('Filters'))).toBe(
            Node.DOCUMENT_POSITION_PRECEDING,
        );
    });

    describe('the switch for samples', () => {
        const show = (samples: boolean) => {
            const onSamplesChange = vi.fn();
            render(
                <FiltersPanel
                    {...defaultProps}
                    filterValues={createFilterValues({ samples })}
                    filterActions={createFilterActions({ onSamplesChange })}
                />
            );
            const toggle = screen.getByRole('switch', { name: /Sample stations/ });
            return { toggle, onSamplesChange };
        };
        const availability = () => screen.queryByRole('group', { name: 'Availability' });

        // Nobody knows which real stations have a free port.
        it('is off to begin with, and then there is no choice by availability', () => {
            const { toggle, onSamplesChange } = show(false);
            expect(toggle).not.toBeChecked();
            expect(availability()).not.toBeInTheDocument();
            fireEvent.click(toggle);
            expect(onSamplesChange).toHaveBeenCalledWith(true);
        });

        it('brings that choice back', () => {
            const { toggle, onSamplesChange } = show(true);
            expect(toggle).toBeChecked();
            expect(availability()).toBeInTheDocument();
            fireEvent.click(toggle);
            expect(onSamplesChange).toHaveBeenCalledWith(false);
        });
    });

    it('should render Filters accordion', () => {
        render(<FiltersPanel {...defaultProps} />);
        expect(screen.getByText('Filters')).toBeInTheDocument();
    });

    it('should render guest mode message when not authenticated', () => {
        render(<FiltersPanel {...defaultProps} authState={createAuthState({ isAuthenticated: false })} />);
        expect(screen.getByText('Guest mode')).toBeInTheDocument();
        expect(screen.getByText('Log in to save cars and personalize filters.')).toBeInTheDocument();
    });

    it('should render login button when not authenticated', () => {
        const onLogin = vi.fn();
        render(
            <FiltersPanel
                {...defaultProps}
                authState={createAuthState({ isAuthenticated: false, onLogin })}
            />
        );

        const loginButton = screen.getByText('Log in');
        expect(loginButton).toBeInTheDocument();
    });

    it('should call onLogin when login button is clicked', () => {
        const onLogin = vi.fn();
        render(
            <FiltersPanel
                {...defaultProps}
                authState={createAuthState({ isAuthenticated: false, onLogin })}
            />
        );

        const loginButton = screen.getByText('Log in');
        fireEvent.click(loginButton);

        expect(onLogin).toHaveBeenCalledTimes(1);
    });

    it('should not render guest mode when authenticated', () => {
        render(<FiltersPanel {...defaultProps} authState={createAuthState({ isAuthenticated: true })} />);
        expect(screen.queryByText('Guest mode')).not.toBeInTheDocument();
    });

    it('should render availability filter buttons', () => {
        render(<FiltersPanel {...defaultProps} filterValues={createFilterValues({ samples: true })} />);
        expect(screen.getByText('All')).toBeInTheDocument();
        expect(screen.getByText('Available')).toBeInTheDocument();
        expect(screen.getByText('Busy')).toBeInTheDocument();
        expect(screen.getByText('Offline')).toBeInTheDocument();
    });

    it('should render distance slider', () => {
        render(
            <FiltersPanel
                {...defaultProps}
                filterValues={createFilterValues({ radiusKm: 10 })}
            />
        );
        openFilters();
        expect(screen.getByText('10 km')).toBeInTheDocument();
    });

    it('should call onRadiusKmChange when distance slider changes', () => {
        const onRadiusKmChange = vi.fn();
        render(
            <FiltersPanel
                {...defaultProps}
                filterActions={createFilterActions({ onRadiusKmChange })}
            />
        );

        openFilters();
        const sliders = screen.getAllByRole('slider');
        const distanceSlider = sliders[0];
        fireEvent.change(distanceSlider, { target: { value: 15 } });

        expect(onRadiusKmChange).toHaveBeenCalled();
    });

    it('should render car selector when authenticated with active car', () => {
        const activeCar = mockCars[0];
        const { container } = render(
            <FiltersPanel
                {...defaultProps}
                authState={createAuthState({ isAuthenticated: true })}
                carState={createCarState({
                    activeCarId: 'car-1',
                    activeCar,
                    cars: mockCars,
                })}
            />
        );

        expect(screen.getAllByText('Selected car').length).toBeGreaterThan(0);
    });

    it('should render add car button when authenticated without cars', () => {
        const onAddCar = vi.fn();
        render(
            <FiltersPanel
                {...defaultProps}
                authState={createAuthState({ isAuthenticated: true, onAddCar })}
                carState={createCarState({
                    activeCarId: null,
                    activeCar: null,
                    cars: [],
                })}
            />
        );

        expect(screen.getByText('Add a car to personalize results.')).toBeInTheDocument();
        expect(screen.getByText('Add car')).toBeInTheDocument();
    });

    it('should call onAddCar when add car button is clicked', () => {
        const onAddCar = vi.fn();
        render(
            <FiltersPanel
                {...defaultProps}
                authState={createAuthState({ isAuthenticated: true, onAddCar })}
                carState={createCarState({
                    activeCarId: null,
                    activeCar: null,
                    cars: [],
                })}
            />
        );

        const addButton = screen.getByText('Add car');
        fireEvent.click(addButton);

        expect(onAddCar).toHaveBeenCalledTimes(1);
    });

    it('should render connector chips', () => {
        render(<FiltersPanel {...defaultProps} />);
        expect(screen.getByText('CCS2')).toBeInTheDocument();
        expect(screen.getByText('Type2')).toBeInTheDocument();
        expect(screen.getByText('CHAdeMO')).toBeInTheDocument();
    });

    it('should call onToggleConnector when connector chip is clicked', () => {
        const onToggleConnector = vi.fn();
        render(
            <FiltersPanel
                {...defaultProps}
                filterActions={createFilterActions({ onToggleConnector })}
            />
        );

        const ccs2Chip = screen.getByText('CCS2');
        fireEvent.click(ccs2Chip);

        expect(onToggleConnector).toHaveBeenCalledWith('CCS2');
    });

    it('should render minimum power slider', () => {
        render(
            <FiltersPanel {...defaultProps} filterValues={createFilterValues({ minKW: 50 })} />
        );
        openFilters();
        const powerText = screen.getByText(/50 kW/);
        expect(powerText).toBeInTheDocument();
    });

    it('should call onMinKWChange when min power slider changes', () => {
        const onMinKWChange = vi.fn();
        render(
            <FiltersPanel
                {...defaultProps}
                filterActions={createFilterActions({ onMinKWChange })}
            />
        );

        openFilters();
        const slider = screen.getAllByRole('slider')[1];
        fireEvent.change(slider, { target: { value: 100 } });

        expect(onMinKWChange).toHaveBeenCalled();
    });

    // They were still there, looked like they worked, and did nothing.
    it('leaves the connectors and the power to the car while it does the filtering', () => {
        const props = {
            ...defaultProps,
            authState: createAuthState({ isAuthenticated: true }),
            carState: createCarState({
                activeCarId: 'car-1',
                activeCar: mockCars[0],
                cars: mockCars,
            }),
        };
        const { rerender } = render(
            <FiltersPanel
                {...props}
                filterValues={createFilterValues({
                    useCarFilter: true,
                    connectorSet: new Set(['CCS2', 'Type2']),
                    minKW: 50,
                })}
            />
        );
        openFilters();
        expect(screen.getByText('CCS2 or Type2, from 50 kW')).toBeInTheDocument();
        expect(screen.queryByText('Connectors')).not.toBeInTheDocument();
        // The distance is the only one left.
        expect(screen.getAllByRole('slider')).toHaveLength(1);

        rerender(<FiltersPanel {...props} />);
        expect(screen.getByText('Connectors')).toBeInTheDocument();
        expect(screen.getAllByRole('slider')).toHaveLength(2);
        expect(screen.queryByText(/from 50 kW/)).not.toBeInTheDocument();
    });

    it('should call onStatusChange when availability button is clicked', () => {
        const onStatusChange = vi.fn();
        render(
            <FiltersPanel
                {...defaultProps}
                filterValues={createFilterValues({ samples: true })}
                filterActions={createFilterActions({ onStatusChange })}
            />
        );

        const availableButton = screen.getByText('Available');
        fireEvent.click(availableButton);

        expect(onStatusChange).toHaveBeenCalledWith('AVAILABLE');
    });

    it('should render my car section when authenticated', () => {
        render(
            <FiltersPanel
                {...defaultProps}
                authState={createAuthState({ isAuthenticated: true })}
                carState={createCarState({
                    activeCarId: 'car-1',
                    activeCar: mockCars[0],
                    cars: mockCars,
                })}
            />
        );

        expect(screen.getByText('My car')).toBeInTheDocument();
    });

    it('should call onSelectCar when car selection changes', () => {
        const onSelectCar = vi.fn();
        render(
            <FiltersPanel
                {...defaultProps}
                authState={createAuthState({ isAuthenticated: true })}
                carState={createCarState({
                    activeCarId: 'car-1',
                    activeCar: mockCars[0],
                    cars: mockCars,
                    onSelectCar,
                })}
            />
        );

        const select = screen.getByDisplayValue('car-1');
        fireEvent.change(select, { target: { value: 'car-2' } });

        expect(onSelectCar).toHaveBeenCalledWith('car-2');
    });

    // Expanded by default, the filters pushed the first station most of the way down
    // a laptop screen.
    it('starts folded, with a line saying what the filters are doing', () => {
        render(
            <FiltersPanel
                {...defaultProps}
                filterValues={createFilterValues({ radiusKm: 20, connectorSet: new Set(['CCS2']) })}
            />
        );
        const toggle = screen.getByRole('button', { name: /^Filters/ });
        expect(toggle).toHaveAttribute('aria-expanded', 'false');
        expect(toggle).toHaveTextContent('Within 20 km, CCS2');
        expect(screen.queryByRole('slider')).not.toBeInTheDocument();
    });

    // Dragging fired one search and one address change per step.
    it('searches once when the slider is let go, not on every step', () => {
        const onRadiusKmChange = vi.fn();
        render(
            <FiltersPanel
                {...defaultProps}
                filterActions={createFilterActions({ onRadiusKmChange })}
            />
        );
        openFilters();
        const slider = screen.getAllByRole('slider')[0];
        const track = slider.closest('.MuiSlider-root')!;
        track.getBoundingClientRect = () =>
            ({ left: 0, width: 100, top: 0, height: 10, bottom: 10, right: 100 }) as DOMRect;

        // jsdom has no pointer capture.
        Object.assign(track, { setPointerCapture: vi.fn(), hasPointerCapture: () => false });

        // A browser sends both kinds. MUI 7 listens to the mouse, MUI 9 to the pointer.
        const send = (step: 'Down' | 'Move' | 'Up', target: Element, clientX: number) => {
            const init = { clientX, pointerId: 1, button: 0, buttons: step === 'Up' ? 0 : 1 };
            fireEvent[`pointer${step}`](target, init);
            fireEvent[`mouse${step}`](target, init);
        };
        send('Down', track, 20);
        send('Move', document.body, 40);
        send('Move', document.body, 60);
        expect(onRadiusKmChange).not.toHaveBeenCalled();
        // The number still follows the thumb while dragging.
        expect(screen.getByText('30 km')).toBeInTheDocument();

        send('Up', document.body, 60);
        expect(onRadiusKmChange).toHaveBeenCalledTimes(1);
        expect(onRadiusKmChange).toHaveBeenCalledWith(30);
    });
});
