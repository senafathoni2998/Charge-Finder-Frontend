import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeStation } from '../../__tests__/fixtures';
import PricingSection from '../PricingSection';

const show = (pricing: object) =>
    render(<PricingSection station={makeStation({ pricing: { currency: 'IDR', perKwh: 0, ...pricing } })} />);

describe('PricingSection', () => {
    it('lists only the rates the station has', () => {
        show({ perKwh: 2700 });
        expect(screen.getByRole('heading', { name: 'Rates' })).toBeInTheDocument();
        expect(screen.getByText('Per kWh')).toBeInTheDocument();
        expect(screen.getByText(/2,700/)).toBeInTheDocument();
        // It used to print a dash for each of the others.
        expect(screen.queryByText('Per minute')).not.toBeInTheDocument();
        expect(screen.queryByText('Parking')).not.toBeInTheDocument();
        expect(screen.queryByText('—')).not.toBeInTheDocument();
    });

    // Fast and ultra fast cost more, and nothing on the page said so until checkout.
    it('shows what the faster speeds cost', () => {
        show({ perKwh: 2500, fastPerKwh: 3000, ultraFastPerKwh: 4000, perMinute: 100, parkingFee: 'Free 1 hour' });
        expect(screen.getByText('Per kWh, fast')).toBeInTheDocument();
        expect(screen.getByText(/3,000/)).toBeInTheDocument();
        expect(screen.getByText('Per kWh, ultra fast')).toBeInTheDocument();
        expect(screen.getByText(/4,000/)).toBeInTheDocument();
        expect(screen.getByText('Per minute')).toBeInTheDocument();
        expect(screen.getByText('Free 1 hour')).toBeInTheDocument();
    });

    it('shows what is asked once per session', () => {
        show({ perKwh: 2500, fastServiceFee: 25_000, ultraFastServiceFee: 57_000 });
        expect(screen.getByText('Service fee per session, fast')).toBeInTheDocument();
        expect(screen.getByText(/25,000/)).toBeInTheDocument();
        expect(screen.getByText('Service fee per session, ultra fast')).toBeInTheDocument();
        expect(screen.getByText(/57,000/)).toBeInTheDocument();
    });

    it('says so when the station has no rates', () => {
        show({});
        expect(screen.getByText('No rates for this station yet.')).toBeInTheDocument();
    });

    it('holds its place while the station loads', () => {
        const { container } = render(<PricingSection station={null} />);
        expect(container.querySelectorAll('.MuiSkeleton-root').length).toBeGreaterThan(0);
    });
});
