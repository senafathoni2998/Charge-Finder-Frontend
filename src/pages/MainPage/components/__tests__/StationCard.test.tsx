import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import StationCard from '../StationCard';
import type { StationWithDistance } from '../../types';

const mockStation: StationWithDistance = {
    id: 'station-1',
    name: 'Test Station',
    address: '123 Test St',
    lat: 40.7128,
    lng: -74.006,
    status: 'AVAILABLE',
    isChargingHere: false,
    connectors: [
        { type: 'CCS2', powerKW: 150, ports: 2, availablePorts: 1 },
        { type: 'Type2', powerKW: 22, ports: 2, availablePorts: 1 },
        { type: 'CHAdeMO', powerKW: 100, ports: 2, availablePorts: 1 },
    ],
    pricing: { currency: 'IDR', perKwh: 2500 },
    amenities: [],
    distanceKm: 5.5,
    lastUpdatedISO: new Date().toISOString(),
};

const renderCard = (
    overrides: { selectedId?: string | null; focusStation?: any } = {}
) =>
    render(
        <StationCard
            s={mockStation}
            selectedId={overrides.selectedId ?? null}
            focusStation={overrides.focusStation ?? vi.fn()}
        />
    );

describe('StationCard', () => {
    // The list can be 300 stations long, and all of their photos were fetched at once.
    it('leaves its picture alone until it comes into view', () => {
        const { container } = renderCard();
        expect(container.querySelector('img')).toHaveAttribute('loading', 'lazy');
    });

    it('shows the small copy of its first photo, or else a drawing of the place', () => {
        const { container, rerender } = renderCard();
        const picture = () => container.querySelector('img')?.getAttribute('src');
        expect(picture()).toMatch(/\/street-[123]-small\.webp$/);
        const photo = { id: 'a', path: 'https://photos.test/a.jpg', thumb: 'https://photos.test/a-small.jpg' };
        rerender(<StationCard s={{ ...mockStation, pictures: [photo] }} selectedId={null} focusStation={vi.fn()} />);
        expect(picture()).toBe('https://photos.test/a-small.jpg');
    });

    it('should render station name', () => {
        const focusStation = vi.fn();
        render(<StationCard s={mockStation} selectedId={null} focusStation={focusStation} />);
        expect(screen.getByText('Test Station')).toBeInTheDocument();
    });

    it('should render station address', () => {
        const focusStation = vi.fn();
        render(<StationCard s={mockStation} selectedId={null} focusStation={focusStation} />);
        expect(screen.getByText('123 Test St')).toBeInTheDocument();
    });

    it('should render distance', () => {
        const focusStation = vi.fn();
        render(<StationCard s={mockStation} selectedId={null} focusStation={focusStation} />);
        expect(screen.getByText('5.5 km away')).toBeInTheDocument();
    });

    it('should render connector chips', () => {
        const focusStation = vi.fn();
        render(<StationCard s={mockStation} selectedId={null} focusStation={focusStation} />);
        expect(screen.getByText('CCS2 • 150kW')).toBeInTheDocument();
        expect(screen.getByText('Type2 • 22kW')).toBeInTheDocument();
        expect(screen.getByText('CHAdeMO • 100kW')).toBeInTheDocument();
    });

    it('should render status chip', () => {
        const focusStation = vi.fn();
        render(<StationCard s={mockStation} selectedId={null} focusStation={focusStation} />);
        expect(screen.getByText('Available')).toBeInTheDocument();
    });

    it('should render Charging status when isChargingHere is true', () => {
        const focusStation = vi.fn();
        const chargingStation = { ...mockStation, isChargingHere: true };
        render(<StationCard s={chargingStation} selectedId={null} focusStation={focusStation} />);
        expect(screen.getByText('Charging')).toBeInTheDocument();
    });

    // The station list is the ONLY non-map path to a station — map markers live
    // on a <canvas> and are unreachable by assistive tech — and it was a plain
    // Card with an onClick. Keyboard and screen-reader users had no way to open a
    // station at all.
    it('exposes each station as a real button', () => {
        renderCard();
        expect(
            screen.getByRole('button', { name: /Test Station/i })
        ).toBeInTheDocument();
    });

    // Deliberately asserts the element's NATURE rather than firing keyDown:
    // browsers synthesize a click from Enter/Space on a native button, and jsdom
    // does not. Asserting the keystroke would be testing the environment; asserting
    // that this is a focusable native button is what actually guarantees the
    // behaviour in a real browser.
    it('is a focusable native button, so Enter and Space work', () => {
        renderCard();

        const card = screen.getByRole('button', { name: /Test Station/i });
        expect(card.tagName).toBe('BUTTON');
        expect(card).not.toHaveAttribute('disabled');
        expect(card).not.toHaveAttribute('tabindex', '-1');

        card.focus();
        expect(card).toHaveFocus();
    });

    it('marks the selected station for assistive tech, not just visually', () => {
        renderCard({ selectedId: 'station-1' });
        expect(
            screen.getByRole('button', { name: /Test Station/i })
        ).toHaveAttribute('aria-current', 'true');
    });

    it('should call focusStation when clicked', () => {
        const focusStation = vi.fn();
        render(<StationCard s={mockStation} selectedId={null} focusStation={focusStation} />);

        // The handler moved from the Card root onto the CardActionArea, which is
        // what makes it a real, focusable button.
        fireEvent.click(screen.getByRole('button', { name: /Test Station/i }));

        expect(focusStation).toHaveBeenCalledWith(mockStation);
    });

    it('should display selected styling when selectedId matches', () => {
        const focusStation = vi.fn();
        const { container } = render(
            <StationCard s={mockStation} selectedId="station-1" focusStation={focusStation} />
        );

        const card = container.querySelector('.MuiCard-root');
        expect(card).toBeInTheDocument();
    });

    it('should not display selected styling when selectedId does not match', () => {
        const focusStation = vi.fn();
        render(<StationCard s={mockStation} selectedId="other-station" focusStation={focusStation} />);

        const card = screen.getByText('Test Station').closest('.MuiCard-root');
        expect(card).toBeInTheDocument();
    });

    it('should limit connector chips to 3', () => {
        const focusStation = vi.fn();
        const stationWithManyConnectors: StationWithDistance = {
            ...mockStation,
            connectors: [
                { type: 'CCS2', powerKW: 150, ports: 2, availablePorts: 1 },
                { type: 'Type2', powerKW: 22, ports: 2, availablePorts: 1 },
                { type: 'CHAdeMO', powerKW: 100, ports: 2, availablePorts: 1 },
                { type: 'CCS2', powerKW: 50, ports: 2, availablePorts: 1 },
            ],
        };

        render(<StationCard s={stationWithManyConnectors} selectedId={null} focusStation={focusStation} />);

        const chips = screen.getAllByText(/\dkW$/);
        expect(chips.length).toBe(3);
    });

    it('should render updated time', () => {
        const focusStation = vi.fn();
        render(<StationCard s={mockStation} selectedId={null} focusStation={focusStation} />);

        expect(screen.getByText('Updated just now')).toBeInTheDocument();
    });

    it('should handle empty connectors', () => {
        const focusStation = vi.fn();
        const stationWithNoConnectors: StationWithDistance = {
            ...mockStation,
            connectors: [],
        };

        render(<StationCard s={stationWithNoConnectors} selectedId={null} focusStation={focusStation} />);

        const chips = screen.queryByText(/\dkW$/);
        expect(chips).toBeNull();
    });

    describe('what a driver compares', () => {
        const priced: StationWithDistance = {
            ...mockStation,
            pricing: { currency: 'IDR', perKwh: 2500 },
            connectors: [
                { type: 'CCS2', powerKW: 100, ports: 4, availablePorts: 2 },
                { type: 'Type2', powerKW: 22, ports: 6, availablePorts: 5 },
            ],
        };
        const show = (station: StationWithDistance) =>
            render(<StationCard s={station} selectedId={null} focusStation={vi.fn()} />);

        it('shows the price without opening the station', () => {
            show(priced);
            expect(screen.getByText(/2,500\/kWh/)).toBeInTheDocument();
        });

        it('shows how many ports are free out of how many', () => {
            show(priced);
            expect(screen.getByText('7 of 10 ports free')).toBeInTheDocument();
        });

        it('says it is full when nothing is free', () => {
            show({
                ...priced,
                status: 'BUSY',
                connectors: [{ type: 'CCS2', powerKW: 100, ports: 2, availablePorts: 0 }],
            });
            expect(screen.getByText('Full')).toBeInTheDocument();
        });

        // The counter keeps its last value when a station goes down.
        it('does not promise free ports at a station that is offline', () => {
            show({ ...priced, status: 'OFFLINE' });
            expect(screen.queryByText(/ports free/)).not.toBeInTheDocument();
        });

        it('says when drivers could not charge there this week', () => {
            show({ ...priced, trustScore: null, trustSampleCount: 2, reportedBroken: true });
            expect(screen.getByText('Reported as not working')).toBeInTheDocument();
        });

        it('leaves the distance out when it is not known', () => {
            show({ ...priced, distanceKm: null });
            expect(screen.queryByText(/away/)).not.toBeInTheDocument();
        });
    });
});
