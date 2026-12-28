import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import StationFacts from '../StationFacts';
import type { Station } from '../../types';

const show = (patch: Partial<Station>) =>
    render(
        <StationFacts
            station={
                {
                    status: 'AVAILABLE',
                    connectors: [{ type: 'CCS2', powerKW: 100, ports: 2, availablePorts: 1 }],
                    pricing: { currency: 'IDR', perKwh: 2500 },
                    ...patch,
                } as Station
            }
        />
    );

const REAL: Partial<Station> = {
    source: { id: 1 },
    status: 'UNKNOWN',
    connectors: [{ type: 'CCS2', powerKW: 120, ports: 2 }],
};

describe('StationFacts', () => {
    it('says of a sample how many ports are free, and what it costs', () => {
        show({});
        expect(screen.getByText('1 of 2 ports free')).toBeInTheDocument();
        expect(screen.getByText(/2,500\/kWh/)).toBeInTheDocument();
    });

    it('says of a real station who runs it and what it costs, and nothing about its ports', () => {
        show({ ...REAL, operator: 'PLN', pricing: { currency: 'IDR', perKwh: 2467 } });
        expect(screen.getByText('PLN')).toBeInTheDocument();
        expect(screen.getByText(/2,467\/kWh/)).toBeInTheDocument();
        expect(screen.queryByText(/ports|full/i)).not.toBeInTheDocument();
    });

    it('leaves out what nobody knows', () => {
        const { container } = show({ ...REAL, pricing: { currency: 'IDR' } });
        expect(container).toBeEmptyDOMElement();
    });
});
