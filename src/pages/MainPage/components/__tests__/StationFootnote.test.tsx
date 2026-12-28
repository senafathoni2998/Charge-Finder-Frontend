import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { StationWithDistance } from '../../types';
import StationFootnote from '../StationFootnote';

const station = (over: Partial<StationWithDistance>) =>
    ({
        lastUpdatedISO: new Date(Date.now() - 5 * 60_000).toISOString(),
        distanceKm: null,
        ...over,
    }) as StationWithDistance;

describe('StationFootnote', () => {
    it('says how far it is, and how old the data of a sample is', () => {
        render(<StationFootnote station={station({ distanceKm: 3.2 })} />);
        expect(screen.getByText('3.2 km away')).toBeInTheDocument();
        expect(screen.getByText('Updated 5 min ago')).toBeInTheDocument();
    });

    // It left an empty line on the page of a real station.
    it('is not there when nothing is known', () => {
        const { container } = render(<StationFootnote station={station({ source: { id: 1 } })} />);
        expect(container).toBeEmptyDOMElement();
    });
});
