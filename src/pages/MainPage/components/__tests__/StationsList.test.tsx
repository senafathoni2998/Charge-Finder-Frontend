import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import StationsList from '../StationsList';
import type { StationWithDistance } from '../../types';

const mockStations: StationWithDistance[] = [
    {
        id: 'station-1',
        name: 'Test Station 1',
        address: '123 Test St',
        lat: 40.7128,
        lng: -74.006,
        status: 'AVAILABLE',
        isChargingHere: false,
        connectors: [{ type: 'CCS2', powerKW: 150, ports: 2, availablePorts: 1 }],
        photos: [],
        pricing: { currency: 'IDR', perKwh: 2500 },
        amenities: [],
        distanceKm: 5.5,
        lastUpdatedISO: new Date().toISOString(),
    },
    {
        id: 'station-2',
        name: 'Test Station 2',
        address: '456 Test Ave',
        lat: 40.7228,
        lng: -74.016,
        status: 'BUSY',
        isChargingHere: false,
        connectors: [{ type: 'Type2', powerKW: 22, ports: 2, availablePorts: 1 }],
        photos: [],
        pricing: { currency: 'IDR', perKwh: 2500 },
        amenities: [],
        distanceKm: 3.2,
        lastUpdatedISO: new Date().toISOString(),
    },
];

// Mock StationCard component
vi.mock('../StationCard', () => ({
    default: ({ s, selectedId, focusStation }: any) => (
        <div data-testid={`station-card-${s.id}`}>
            <div>{s.name}</div>
            <div>{s.address}</div>
            <div>Selected: {selectedId === s.id ? 'yes' : 'no'}</div>
            <button onClick={() => focusStation(s)}>Focus</button>
        </div>
    ),
}));

describe('StationsList', () => {
    // A screen reader announces "list, 12 items" only if it is actually a list.
    // A pile of sibling divs gives no sense of how many results there are or
    // where you are in them.
    it('renders the results as a list with one item per station', () => {
        render(
            <StationsList stations={mockStations} selectedId={null} onFocusStation={vi.fn()} />
        );

        expect(screen.getByRole('list')).toBeInTheDocument();
        expect(screen.getAllByRole('listitem')).toHaveLength(2);
    });

    it('does not render an empty list element when there is nothing to list', () => {
        render(
            <StationsList
                stations={[]}
                totalCount={0}
                selectedId={null}
                onFocusStation={vi.fn()}
            />
        );

        expect(screen.queryByRole('list')).not.toBeInTheDocument();
    });

    it('should render the Stations header', () => {
        const onFocusStation = vi.fn();
        render(
            <StationsList stations={mockStations} selectedId={null} onFocusStation={onFocusStation} />
        );

        expect(screen.getByText('Stations')).toBeInTheDocument();
    });

    it('should render station count badge', () => {
        const onFocusStation = vi.fn();
        render(
            <StationsList stations={mockStations} selectedId={null} onFocusStation={onFocusStation} />
        );

        expect(screen.getByText('2')).toBeInTheDocument();
    });

    it('should render all stations', () => {
        const onFocusStation = vi.fn();
        render(
            <StationsList stations={mockStations} selectedId={null} onFocusStation={onFocusStation} />
        );

        expect(screen.getByTestId('station-card-station-1')).toBeInTheDocument();
        expect(screen.getByTestId('station-card-station-2')).toBeInTheDocument();
    });

    // These two previously asserted the filter message for a plain empty list.
    // That message was shown for every empty case — including while the first
    // fetch was still in flight and when the network had failed — so a brand new
    // user's most likely first experience was being told their filters were wrong
    // when they had not set any.
    it('should say nothing is nearby when nothing loaded at all', () => {
        const onFocusStation = vi.fn();
        render(
            <StationsList stations={[]} totalCount={0} selectedId={null} onFocusStation={onFocusStation} />
        );

        expect(screen.getByText('No charging stations nearby.')).toBeInTheDocument();
        expect(screen.queryByText('No stations match your filters.')).not.toBeInTheDocument();
    });

    it('should blame the filters only when stations exist but none match', () => {
        const onFocusStation = vi.fn();
        render(
            <StationsList stations={[]} totalCount={7} selectedId={null} onFocusStation={onFocusStation} />
        );

        expect(screen.getByText('No stations match your filters.')).toBeInTheDocument();
        expect(
            screen.getByText('Try other words or a wider distance, or clear the filters.')
        ).toBeInTheDocument();
    });

    it('should offer to clear the filters when they are what hid everything', () => {
        const onClearFilters = vi.fn();
        render(
            <StationsList
                stations={[]}
                totalCount={7}
                selectedId={null}
                onFocusStation={vi.fn()}
                onClearFilters={onClearFilters}
            />
        );

        fireEvent.click(screen.getByText('Clear filters'));
        expect(onClearFilters).toHaveBeenCalled();
    });

    it('should show skeletons while loading, not an empty message', () => {
        render(
            <StationsList stations={[]} totalCount={0} loading selectedId={null} onFocusStation={vi.fn()} />
        );

        expect(screen.getByTestId('stations-loading')).toBeInTheDocument();
        expect(screen.queryByText('No stations match your filters.')).not.toBeInTheDocument();
        expect(screen.queryByText('No charging stations nearby.')).not.toBeInTheDocument();
    });

    it('should show an error state with a retry action, not an empty message', () => {
        const onRetry = vi.fn();
        render(
            <StationsList
                stations={[]}
                totalCount={0}
                error="boom"
                selectedId={null}
                onFocusStation={vi.fn()}
                onRetry={onRetry}
            />
        );

        expect(screen.getByText("Couldn't load nearby stations.")).toBeInTheDocument();
        expect(screen.queryByText('No charging stations nearby.')).not.toBeInTheDocument();

        fireEvent.click(screen.getByText('Try again'));
        expect(onRetry).toHaveBeenCalled();
    });

    it('should hide the count badge while loading rather than showing a misleading 0', () => {
        render(
            <StationsList stations={[]} totalCount={0} loading selectedId={null} onFocusStation={vi.fn()} />
        );

        expect(screen.queryByText('0')).not.toBeInTheDocument();
    });

    it('should show correct count for single station', () => {
        const onFocusStation = vi.fn();
        render(
            <StationsList stations={[mockStations[0]]} selectedId={null} onFocusStation={onFocusStation} />
        );

        expect(screen.getByText('1')).toBeInTheDocument();
    });

    it('should show zero count when a completed load found nothing', () => {
        const onFocusStation = vi.fn();
        render(
            <StationsList stations={[]} totalCount={0} selectedId={null} onFocusStation={onFocusStation} />
        );

        expect(screen.getByText('0')).toBeInTheDocument();
    });

    it('should pass selectedId to station cards', () => {
        const onFocusStation = vi.fn();
        render(
            <StationsList stations={mockStations} selectedId="station-1" onFocusStation={onFocusStation} />
        );

        expect(screen.getByText('Selected: yes')).toBeInTheDocument();
        expect(screen.getByText('Selected: no')).toBeInTheDocument();
    });

    it('should pass onFocusStation to station cards', () => {
        const onFocusStation = vi.fn();
        const { getAllByText } = render(
            <StationsList stations={mockStations} selectedId={null} onFocusStation={onFocusStation} />
        );

        const focusButtons = getAllByText('Focus');
        expect(focusButtons.length).toBe(2);
    });

    // With 300 stations nearby, opening the list froze a slow phone for five seconds.
    it('starts with twenty stations and shows more when asked', () => {
        const many = Array.from({ length: 45 }, (_, i) => ({ ...mockStations[0], id: `s${i}` }));
        render(<StationsList stations={many} selectedId={null} onFocusStation={vi.fn()} />);
        expect(screen.getByText('45')).toBeInTheDocument();
        expect(screen.getAllByRole('listitem')).toHaveLength(20);

        fireEvent.click(screen.getByRole('button', { name: 'Show more (25 left)' }));
        expect(screen.getAllByRole('listitem')).toHaveLength(40);
        expect(screen.getAllByRole('listitem')[20]).toHaveFocus();
        fireEvent.click(screen.getByRole('button', { name: 'Show more (5 left)' }));
        expect(screen.getAllByRole('listitem')).toHaveLength(45);
        expect(screen.queryByRole('button', { name: /Show more/ })).not.toBeInTheDocument();
        // The button took the focus with it, so a keyboard started again at the top.
        expect(screen.getAllByRole('listitem')[40]).toHaveFocus();
    });

    // Every pan of the map starts a new request. Swapping the whole list for grey
    // boxes each time made it impossible to read while exploring.
    it('keeps the current results on screen while newer ones load', () => {
        render(
            <StationsList stations={mockStations} loading selectedId={null} onFocusStation={vi.fn()} />
        );
        expect(screen.getByTestId('station-card-station-1')).toBeInTheDocument();
        expect(screen.queryByTestId('stations-loading')).not.toBeInTheDocument();
        expect(screen.getByText('2')).toBeInTheDocument();
    });
});
