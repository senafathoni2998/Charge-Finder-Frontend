import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeCar, makeStation } from '../../__tests__/fixtures';
import ConnectorsSection from '../ConnectorsSection';

describe('ConnectorsSection', () => {
    it('lists every connector with its power and free ports', () => {
        render(<ConnectorsSection station={makeStation()} live={false} cars={[]} />);
        expect(screen.getByRole('heading', { name: 'Connectors' })).toBeInTheDocument();
        expect(screen.getByText('CCS2')).toBeInTheDocument();
        expect(screen.getByText('100 kW')).toBeInTheDocument();
        expect(screen.getByText('2 of 4 free')).toBeInTheDocument();
        expect(screen.getByText('5 of 6 free')).toBeInTheDocument();
    });

    it('marks the ones that fit the driver', () => {
        render(<ConnectorsSection station={makeStation()} live={false} cars={[makeCar()]} />);
        expect(screen.getAllByText('Fits your car')).toHaveLength(1);
    });

    it('says when the numbers are live', () => {
        const { rerender } = render(
            <ConnectorsSection station={makeStation()} live={false} cars={[]} />
        );
        expect(screen.queryByText('Live')).not.toBeInTheDocument();
        rerender(<ConnectorsSection station={makeStation()} live cars={[]} />);
        expect(screen.getByText('Live')).toBeInTheDocument();
    });

    // The port counter keeps its last value when a station goes down, so an offline
    // one still promised free ports.
    it('promises no free ports at a station that is offline', () => {
        render(
            <ConnectorsSection station={makeStation({ status: 'OFFLINE' })} live cars={[]} />
        );
        expect(screen.queryByText(/free/)).not.toBeInTheDocument();
        expect(screen.queryByText('Live')).not.toBeInTheDocument();
    });

    it('says so when nothing is known about the connectors', () => {
        render(<ConnectorsSection station={makeStation({ connectors: [] })} live cars={[]} />);
        expect(screen.getByText('No connector information yet.')).toBeInTheDocument();
    });

    it('holds its place while the station loads', () => {
        const { container } = render(<ConnectorsSection station={null} live={false} cars={[]} />);
        expect(container.querySelectorAll('.MuiSkeleton-root').length).toBeGreaterThan(0);
    });
});
