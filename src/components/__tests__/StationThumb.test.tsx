import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { Station } from '../../models/model';
import StationThumb from '../StationThumb';

const make = (id: string): Station => ({
    id,
    name: id,
    lat: 0,
    lng: 0,
    address: '',
    connectors: [],
    status: 'UNKNOWN',
    lastUpdatedISO: '',
    pricing: { currency: 'IDR' },
    amenities: [],
    pictures: [{ id: 'p', path: `https://photos.test/${id}.jpg`, thumb: `https://photos.test/${id}-small.jpg` }],
});

// The browser keeps showing the old one until the new one is there, next to another name.
it('does not keep the picture of the station before it', () => {
    const { container, rerender } = render(<StationThumb station={make('a')} />);
    const before = container.querySelector('img');
    expect(before).toHaveAttribute('src', 'https://photos.test/a-small.jpg');
    rerender(<StationThumb station={make('b')} />);
    expect(container.querySelector('img')).not.toBe(before);
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://photos.test/b-small.jpg');
});
