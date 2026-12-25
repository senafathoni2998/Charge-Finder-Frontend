import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchChargingHistory = vi.fn();
vi.mock('../../../../api/chargingHistory', () => ({
    fetchChargingHistory: (...args: unknown[]) => fetchChargingHistory(...args),
}));

import ChargingHistoryCard from '../ChargingHistoryCard';

// As the server sends it.
const session = {
    _id: 'h1',
    station: 'st1',
    stationName: 'Central Plaza',
    stationAddress: 'Jl. MH Thamrin',
    vehicleName: 'Tesla Model 3',
    connectorType: 'CCS2',
    ticketKwh: 35.4,
    startedAt: new Date(2025, 0, 12, 8, 30).toISOString(),
    endedAt: new Date(2025, 0, 12, 9).toISOString(),
    outcome: 'COMPLETED',
    progressPercent: 100,
    startingBatteryPercent: 41,
    batteryPercentage: 88,
};

const show = async (history: unknown[]) => {
    fetchChargingHistory.mockResolvedValue({ ok: true, history });
    render(
        <MemoryRouter>
            <ChargingHistoryCard />
        </MemoryRouter>
    );
    await act(async () => {});
};

describe('ChargingHistoryCard', () => {
    beforeEach(() => vi.clearAllMocks());

    it('tells where, when, with which car, and what it did for the battery', async () => {
        await show([session]);
        expect(screen.getByRole('link', { name: 'Central Plaza' })).toHaveAttribute(
            'href',
            '/station/st1'
        );
        expect(screen.getByText(/^Sun, Jan 12, 09:00.AM$/)).toBeInTheDocument();
        expect(screen.getByText('Tesla Model 3, CCS2')).toBeInTheDocument();
        expect(screen.getByText('Battery from 41% to 88%')).toBeInTheDocument();
        expect(screen.getByText('Completed')).toBeInTheDocument();
    });

    it('calls a session that was stopped what it is', async () => {
        await show([{ ...session, outcome: 'CANCELLED' }]);
        expect(screen.getByText('Stopped')).toBeInTheDocument();
    });

    it('does not call it a change when the battery stayed the same', async () => {
        await show([{ ...session, startingBatteryPercent: 40, batteryPercentage: 40 }]);
        expect(screen.getByText('Battery 40%')).toBeInTheDocument();
    });

    it('leaves out what it does not know', async () => {
        await show([
            {
                _id: 'h2',
                station: null,
                stationName: '',
                vehicleName: null,
                connectorType: null,
                endedAt: null,
                outcome: 'COMPLETED',
                startingBatteryPercent: null,
                batteryPercentage: 60,
            },
        ]);
        const row = screen.getByRole('listitem');
        expect(within(row).getByText('Charging session')).toBeInTheDocument();
        expect(within(row).getByText('Battery 60%')).toBeInTheDocument();
        expect(within(row).queryByRole('link')).not.toBeInTheDocument();
        expect(row.textContent).not.toMatch(/null|undefined|NaN|Invalid/);
    });

    it('says how far back it goes, also when there is nothing', async () => {
        await show([]);
        expect(screen.getByText('The last 3 days')).toBeInTheDocument();
        expect(screen.getByText('No charging in the last 3 days.')).toBeInTheDocument();
    });

    it('offers to try again when it could not be loaded', async () => {
        fetchChargingHistory.mockResolvedValueOnce({ ok: false, history: [], error: 'boom' });
        render(
            <MemoryRouter>
                <ChargingHistoryCard />
            </MemoryRouter>
        );
        expect(await screen.findByText('boom')).toBeInTheDocument();
        fetchChargingHistory.mockResolvedValue({ ok: true, history: [session] });
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
        expect(await screen.findByText('Central Plaza')).toBeInTheDocument();
    });
});
