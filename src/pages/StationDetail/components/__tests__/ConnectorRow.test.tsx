import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Connector } from '../../../../models/model';
import ConnectorRow from '../ConnectorRow';

const connector = (over: Partial<Connector> = {}): Connector => ({
    type: 'CCS2',
    powerKW: 50,
    ports: 4,
    availablePorts: 2,
    ...over,
});

describe('ConnectorRow', () => {
    it('shows the type, the power and how many ports are free', () => {
        render(<ConnectorRow c={connector()} fits={false} offline={false} />);
        expect(screen.getByText('CCS2')).toBeInTheDocument();
        expect(screen.getByText('50 kW')).toBeInTheDocument();
        expect(screen.getByText('2 of 4 free')).toBeInTheDocument();
    });

    it('says "Full" when no port is free', () => {
        render(<ConnectorRow c={connector({ availablePorts: 0 })} fits={false} offline={false} />);
        expect(screen.getByText('Full')).toBeInTheDocument();
        expect(screen.queryByText(/free/)).not.toBeInTheDocument();
    });

    it('never claims more free ports than there are', () => {
        render(<ConnectorRow c={connector({ ports: 2, availablePorts: 5 })} fits={false} offline={false} />);
        expect(screen.getByText('2 of 2 free')).toBeInTheDocument();
    });
});
