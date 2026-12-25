import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import StationHeader from '../StationHeader';

describe('StationHeader', () => {
    it('should render default title', () => {
        render(<StationHeader />);
        expect(screen.getByRole('heading', { level: 1, name: 'Add station' })).toBeInTheDocument();
        expect(screen.getByText(/drivers can find it on the map/)).toBeInTheDocument();
    });

    it('should render custom title', () => {
        render(<StationHeader title="New Station" subtitle="Subtitle" />);
        expect(screen.getByText('New Station')).toBeInTheDocument();
        expect(screen.getByText('Subtitle')).toBeInTheDocument();
    });
});
