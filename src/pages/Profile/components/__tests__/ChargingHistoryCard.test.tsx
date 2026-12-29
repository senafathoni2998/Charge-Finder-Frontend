import { configureStore } from '@reduxjs/toolkit';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import authReducer, { setCars, type UserCar } from '../../../../features/auth/authSlice';

const fetchChargingMonth = vi.fn();
vi.mock('../../../../api/chargingHistory', () => ({
    fetchChargingMonth: (...args: unknown[]) => fetchChargingMonth(...args),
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
    chargingSpeed: 'FAST',
    ticketKwh: 35.4,
    deliveredKwh: 30.2,
    amountIdr: 131_200,
    pricePerKwhIdr: 3000,
    serviceFeeIdr: 25_000,
    startedAt: new Date(2025, 0, 12, 8, 30).toISOString(),
    endedAt: new Date(2025, 0, 12, 9).toISOString(),
    outcome: 'COMPLETED',
    progressPercent: 100,
    startingBatteryPercent: 41,
    batteryPercentage: 88,
};
const total = { sessions: 1, deliveredKwh: 30.2, amountIdr: 131_200, unpriced: 0 };
const nothing = { ok: true, history: [], total: { sessions: 0, deliveredKwh: 0, amountIdr: 0, unpriced: 0 } };

const open = async () => {
    const store = configureStore({ reducer: { auth: authReducer } });
    render(
        <Provider store={store}>
            <MemoryRouter>
                <ChargingHistoryCard />
            </MemoryRouter>
        </Provider>
    );
    await act(async () => {});
    /** What the server says about the car. */
    return async (chargingStatus: string) => {
        const car = { id: 'v1', name: 'Kona', connectorTypes: [], chargingStatus } as unknown as UserCar;
        await act(async () => void store.dispatch(setCars({ cars: [car], activeCarId: 'v1' })));
    };
};
const show = async (history: unknown[], sum: Partial<typeof total> = {}) => {
    fetchChargingMonth.mockResolvedValue({ ok: true, history, total: { ...total, sessions: history.length, ...sum } });
    await open();
};
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const press = async (name: string | RegExp) => {
    fireEvent.click(button(name));
    await act(async () => {});
};

describe('ChargingHistoryCard', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.useFakeTimers({ toFake: ['Date'], now: new Date(2025, 0, 31, 23, 0) });
    });
    afterEach(() => vi.useRealTimers());

    // The total is in rupiah, and nobody paid any.
    it('says that all of it was simulated', async () => {
        await show([session]);
        expect(screen.getByText('At sample stations. The payments are simulated.')).toBeInTheDocument();
    });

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
        // It is from before prices were kept, so there is nothing to put on a receipt.
        expect(within(row).queryByRole('button')).not.toBeInTheDocument();
        expect(row.textContent).not.toMatch(/null|undefined|NaN|Invalid/);
    });

    // The card went on saying that there was no charging this month.
    it('has a session as soon as it is over', async () => {
        fetchChargingMonth.mockResolvedValue(nothing);
        const say = await open();
        await say('CHARGING');
        expect(fetchChargingMonth).toHaveBeenCalledTimes(1);

        fetchChargingMonth.mockResolvedValue({ ok: true, history: [session], total });
        await say('IDLE');
        expect(screen.getByText('Central Plaza')).toBeInTheDocument();
        expect(fetchChargingMonth).toHaveBeenCalledTimes(2);
    });

    it('offers to try again when it could not be loaded', async () => {
        fetchChargingMonth.mockResolvedValueOnce({ ok: false, error: 'boom' });
        await open();
        expect(screen.getByText('boom')).toBeInTheDocument();
        fetchChargingMonth.mockResolvedValue({ ok: true, history: [session], total });
        await press('Retry');
        expect(screen.getByText('Central Plaza')).toBeInTheDocument();
    });

    describe('a month at a time', () => {
        const asked = () => fetchChargingMonth.mock.calls.map(([month]) => month);

        // Only the last three days could be seen.
        it('starts with this one, and goes back', async () => {
            fetchChargingMonth.mockResolvedValue(nothing);
            await open();
            expect(screen.getByText('January 2025')).toHaveAttribute('aria-live', 'polite');
            expect(screen.getByText('No charging in January 2025.')).toBeInTheDocument();
            expect(button('Next month')).toBeDisabled();

            await press('Previous month');
            expect(screen.getByText('December 2024')).toBeInTheDocument();
            expect(asked()).toEqual([new Date(2025, 0, 1), new Date(2024, 11, 1)]);

            await press('Next month');
            expect(screen.getByText('January 2025')).toBeInTheDocument();
            expect(button('Next month')).toBeDisabled();
        });

        // The sessions of one month stood under the name of another.
        it('does not show the sessions of another month while it loads', async () => {
            await show([session]);
            fetchChargingMonth.mockReturnValue(new Promise(() => {}));
            await press('Previous month');
            expect(screen.queryByText('Central Plaza')).not.toBeInTheDocument();
            expect(screen.queryByText(/131,200/)).not.toBeInTheDocument();
        });

        it('adds it up', async () => {
            const other = { ...session, _id: 'h2' };
            await show([session, other], { deliveredKwh: 60.4, amountIdr: 262_400 });
            expect(screen.getByText(/262,400/)).toBeInTheDocument();
            expect(screen.getByText('2 sessions, 60.4 kWh')).toBeInTheDocument();
            expect(screen.queryByText(/^Showing the latest|on record/)).not.toBeInTheDocument();
        });

        it('says so when it has no price of some of them', async () => {
            await show([session, { ...session, _id: 'h2', amountIdr: undefined }], { unpriced: 1 });
            expect(screen.getByText('1 session has no price on record.')).toBeInTheDocument();
            expect(screen.getAllByRole('button', { name: /Receipt/ })).toHaveLength(1);
            // It is in the energy of the month, so it says how much of that it was.
            expect(screen.getByText('30.2 kWh')).toBeInTheDocument();
        });

        it('does not call it free when it has no price of any', async () => {
            const unknown = { ...session, amountIdr: undefined, deliveredKwh: undefined };
            await show([unknown], { deliveredKwh: 0, amountIdr: 0, unpriced: 1 });
            expect(screen.queryByText(/IDR/)).not.toBeInTheDocument();
            expect(screen.getByText(/^1 session has no price on record/)).toBeInTheDocument();
        });

        it('says so when there are more than it lists', async () => {
            await show([session], { sessions: 130 });
            expect(screen.getByText('Showing the latest 1.')).toBeInTheDocument();
        });
    });

    describe('the receipt', () => {
        it('has all of it', async () => {
            await show([session]);
            const row = screen.getByRole('listitem');
            expect(within(row).getByText(/^30.2 kWh, IDR.131,200$/)).toBeInTheDocument();

            await press(/^Receipt, Central Plaza, Sun, Jan 12, 09:00.AM$/);
            const receipt = within(screen.getByRole('dialog', { name: 'Charging receipt' }));
            for (const text of [
                'Central Plaza',
                'Jl. MH Thamrin',
                'Tesla Model 3',
                'CCS2, Fast',
                '41% to 88%',
                '30.2 kWh',
                /^January 12, 2025, 8:30 . 9:00.AM$/,
                /131,200/,
            ]) {
                expect(receipt.getByText(text)).toBeInTheDocument();
            }

            fireEvent.click(receipt.getByRole('button', { name: 'Close' }));
            await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        });

        it('leaves out what it does not know', async () => {
            await show([
                {
                    ...session,
                    stationAddress: undefined,
                    vehicleName: null,
                    startingBatteryPercent: null,
                    batteryPercentage: null,
                },
            ]);
            await press(/^Receipt, Central Plaza/);
            const receipt = screen.getByRole('dialog', { name: 'Charging receipt' });
            expect(within(receipt).queryByText('Car')).not.toBeInTheDocument();
            expect(within(receipt).queryByText('Battery')).not.toBeInTheDocument();
            expect(receipt.textContent).not.toMatch(/null|undefined|NaN|Invalid/);
        });
    });
});
