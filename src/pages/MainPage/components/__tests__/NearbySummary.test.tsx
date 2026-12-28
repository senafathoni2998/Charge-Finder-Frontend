import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import NearbySummary from '../NearbySummary';
import type { StationWithDistance } from '../../types';

const station = (name: string, patch: object = {}) =>
    ({
        id: name,
        name,
        status: 'AVAILABLE',
        distanceKm: 1.2,
        connectors: [{ type: 'CCS2', powerKW: 100, ports: 2, availablePorts: 1 }],
        ...patch,
    }) as unknown as StationWithDistance;

const actions = () => ({
    onOpenList: vi.fn(),
    onRetry: vi.fn(),
    onClearFilters: vi.fn(),
    onWiden: vi.fn(),
});

const show = (patch: object = {}) => {
    const props = {
        stations: [] as StationWithDistance[],
        totalCount: 0,
        radiusKm: 20,
        loading: false,
        error: null,
        ...actions(),
        ...patch,
    };
    render(<NearbySummary {...props} />);
    return props;
};

describe('NearbySummary', () => {
    it('answers "where can I charge now" and opens the list', () => {
        const props = show({ stations: [station('Central Plaza'), station('Kuningan')], totalCount: 2 });
        const button = screen.getByRole('button', { name: /2 stations within 20 km/ });
        // The distance comes first: a long name is cut off at the end of the line.
        expect(button).toHaveTextContent('Nearest free, 1.2 km: Central Plaza');
        fireEvent.click(button);
        expect(props.onOpenList).toHaveBeenCalled();
    });

    it('does not call a full or busy station free', () => {
        show({
            stations: [
                station('Full', { connectors: [{ type: 'CCS2', powerKW: 100, ports: 2, availablePorts: 0 }] }),
                station('Busy', { status: 'BUSY' }),
                station('Third', { distanceKm: null }),
            ],
            totalCount: 3,
        });
        expect(screen.getByText('Nearest free: Third')).toBeInTheDocument();
    });

    it('does not send somebody to the station they are charging at', () => {
        show({
            stations: [station('Here', { isChargingHere: true }), station('Next', { distanceKm: null })],
            totalCount: 2,
        });
        expect(screen.getByText('Nearest free: Next')).toBeInTheDocument();
    });

    // Its ports are free because nobody can use them.
    it.each([
        ['reported as not working', { reportedBroken: true }],
        ['with a poor score', { trustScore: 39 }],
    ])('does not send anybody to a station %s', (_, bad) => {
        show({
            stations: [station('Bad', bad), station('Next', { distanceKm: null, trustScore: 40 })],
            totalCount: 2,
        });
        expect(screen.getByText('Nearest free: Next')).toBeInTheDocument();
    });

    it('does not say that nothing is free when the free ones do not work', () => {
        show({ stations: [station('Busy', { status: 'BUSY' }), station('Bad', { reportedBroken: true })], totalCount: 2 });
        expect(screen.getByText('The free ones are reported as not working')).toBeInTheDocument();
    });

    it('says so when nothing is free', () => {
        show({ stations: [station('Busy', { status: 'BUSY' })], totalCount: 1 });
        expect(screen.getByText('None are free right now')).toBeInTheDocument();
    });

    it('shows that it is still looking', () => {
        show({ loading: true });
        expect(screen.getByRole('status')).toHaveTextContent('Loading nearby stations');
    });

    it('offers another try after a failure', () => {
        const props = show({ error: 'boom' });
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(props.onRetry).toHaveBeenCalled();
    });

    it('offers to clear the filters when they hid everything', () => {
        const props = show({ totalCount: 5 });
        fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
        expect(props.onClearFilters).toHaveBeenCalled();
    });

    it('offers a wider search when nothing is nearby, until it cannot go wider', () => {
        const props = show();
        fireEvent.click(screen.getByRole('button', { name: 'Search up to 50 km' }));
        expect(props.onWiden).toHaveBeenCalled();
    });

    it('does not offer a wider search at the widest setting', () => {
        show({ radiusKm: 50 });
        expect(screen.getByText('No charging stations nearby.')).toBeInTheDocument();
        expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });

    describe('among real stations', () => {
        const real = (name: string, patch: object = {}) =>
            station(name, {
                source: { id: 1 },
                status: 'UNKNOWN',
                connectors: [{ type: 'CCS2', powerKW: 100, ports: 2 }],
                ...patch,
            });

        it('names the nearest one, without saying that it is free', () => {
            show({ stations: [real('KM 57 A'), real('Kuningan')], totalCount: 2 });
            expect(screen.getByText('Nearest, 1.2 km: KM 57 A')).toBeInTheDocument();
            expect(screen.queryByText(/free/i)).not.toBeInTheDocument();
        });

        it('passes by one that is closed or does not work', () => {
            show({
                stations: [
                    real('Closed', { status: 'OFFLINE' }),
                    real('Broken', { reportedBroken: true }),
                    real('Next', { distanceKm: null }),
                ],
                totalCount: 3,
            });
            expect(screen.getByText('Nearest: Next')).toBeInTheDocument();
        });

        it('says so when none of them can be used', () => {
            show({ stations: [real('Closed', { status: 'OFFLINE' })], totalCount: 1 });
            expect(screen.getByText('All of them are closed or reported as not working')).toBeInTheDocument();
        });
    });
});
