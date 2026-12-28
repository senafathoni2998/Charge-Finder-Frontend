import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeStation } from '../../__tests__/fixtures';
import AmenitiesSection from '../AmenitiesSection';

describe('AmenitiesSection', () => {
    it('lists the amenities', () => {
        render(<AmenitiesSection station={makeStation({ amenities: ['Coffee', 'Wi-Fi'] })} />);
        expect(screen.getByRole('heading', { name: 'Amenities' })).toBeInTheDocument();
        expect(screen.getByText('Coffee')).toBeInTheDocument();
        expect(screen.getByText('Wi-Fi')).toBeInTheDocument();
    });

    it('takes no room when there are none', () => {
        const { container } = render(<AmenitiesSection station={makeStation()} />);
        expect(container).toBeEmptyDOMElement();
    });
});
