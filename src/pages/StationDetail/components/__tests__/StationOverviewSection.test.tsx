import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeCar, makeStation } from '../../__tests__/fixtures';
import StationOverviewSection from '../StationOverviewSection';

const setup = (over: Partial<ComponentProps<typeof StationOverviewSection>> = {}) => {
    const props = {
        station: makeStation(),
        isChargingHere: false,
        cars: [makeCar()],
        distanceKm: 3.46,
        onOpenMaps: vi.fn(),
        onShare: vi.fn(),
        onReserve: vi.fn(),
        onReport: vi.fn(),
        ...over,
    };
    render(<StationOverviewSection {...props} />);
    return props;
};

describe('StationOverviewSection', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('answers the first questions at the top of the page', () => {
        setup({
            station: makeStation({
                ratingAverage: 4.6,
                ratingCount: 12,
                trustScore: 92,
                trustSampleCount: 14,
            }),
        });
        expect(screen.getByRole('heading', { level: 1, name: 'Central Plaza' })).toBeInTheDocument();
        expect(screen.getByText('Jl. MH Thamrin, Jakarta')).toBeInTheDocument();
        expect(screen.getByText('Available')).toBeInTheDocument();
        expect(screen.getByText('7 of 10 ports free')).toBeInTheDocument();
        expect(screen.getByText(/2,700\/kWh/)).toBeInTheDocument();
        expect(screen.getByText(/92% works/)).toBeInTheDocument();
        expect(screen.getByText('3.5 km away')).toBeInTheDocument();
        expect(screen.getByText('Updated 5 min ago')).toBeInTheDocument();
    });

    it('puts what failed this week before the score of the last two months', () => {
        setup({
            station: makeStation({ trustScore: 92, trustSampleCount: 14, reportedBroken: true }),
        });
        expect(screen.getByText('Reported as not working')).toBeInTheDocument();
        expect(screen.queryByText(/92% works/)).not.toBeInTheDocument();
    });

    // It measured from the middle of Jakarta when the location was unknown.
    it('leaves the distance out when it is not known', () => {
        setup({ distanceKm: null });
        expect(screen.queryByText(/away/)).not.toBeInTheDocument();
    });

    it('says which cars can plug in here', () => {
        setup({
            cars: [makeCar(), makeCar({ id: 'v2', name: 'Leaf', connectorTypes: ['CHAdeMO'] })],
        });
        expect(screen.getByText('Fits Ioniq 5')).toBeInTheDocument();
    });

    it('warns when no car can', () => {
        setup({ cars: [makeCar({ name: 'Leaf', connectorTypes: ['CHAdeMO'] })] });
        expect(screen.getByText("Doesn't fit Leaf")).toBeInTheDocument();
    });

    it('claims nothing about a car whose plugs are unknown', () => {
        setup({ cars: [makeCar({ connectorTypes: [] })] });
        expect(screen.queryByText(/fit/i)).not.toBeInTheDocument();
    });

    // Every station came with gradient blocks labelled as if they were photos.
    it('shows a photo only when there is one', () => {
        setup({
            station: makeStation({ photos: [{ label: 'Entrance', gradient: 'red' }] }),
        });
        expect(screen.queryByRole('img')).not.toBeInTheDocument();
        expect(screen.queryByText('Entrance')).not.toBeInTheDocument();
    });

    it('shows the uploaded photo', () => {
        setup({ station: makeStation({ featuredImage: 'https://img.test/a.jpg' }) });
        expect(screen.getByRole('img', { name: 'Photo of Central Plaza' })).toBeInTheDocument();
    });

    it('keeps the other actions within reach', () => {
        const props = setup();
        fireEvent.click(screen.getByRole('button', { name: 'Directions' }));
        fireEvent.click(screen.getByRole('button', { name: 'Reserve' }));
        fireEvent.click(screen.getByRole('button', { name: 'Report' }));
        fireEvent.click(screen.getByRole('button', { name: 'Share' }));
        for (const handler of [props.onOpenMaps, props.onReserve, props.onReport, props.onShare]) {
            expect(handler).toHaveBeenCalledTimes(1);
        }
    });

    it('offers visitors only what works without an account', () => {
        setup({ onReserve: undefined, onReport: undefined });
        expect(screen.getByRole('button', { name: 'Directions' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Reserve' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Report' })).not.toBeInTheDocument();
    });

    it('copies the coordinates for use in another app', async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
        setup();
        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Copy coordinates' }));
        });
        expect(writeText).toHaveBeenCalledWith('-6.20090, 106.81670');
        expect(screen.getByText('Copied')).toBeInTheDocument();
    });

    it('shows the notes when there are any', () => {
        setup({ station: makeStation({ notes: 'Enter through the basement.' }) });
        expect(screen.getByText('Enter through the basement.')).toBeInTheDocument();
    });

    it('holds its place while the station loads', () => {
        const { container } = render(
            <StationOverviewSection
                station={null}
                isChargingHere={false}
                cars={[]}
                distanceKm={null}
                onOpenMaps={vi.fn()}
                onShare={vi.fn()}
            />
        );
        expect(container.querySelectorAll('.MuiSkeleton-root').length).toBeGreaterThan(0);
        expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });
});
