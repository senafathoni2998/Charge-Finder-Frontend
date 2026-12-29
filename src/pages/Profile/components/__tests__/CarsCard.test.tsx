import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import authReducer, { type AuthState } from '../../../../features/auth/authSlice';

const fetchMyVehicles = vi.fn();
const setActiveVehicleRequest = vi.fn();
const deleteVehicleRequest = vi.fn();
vi.mock('../../../../api/vehicles', () => ({
    fetchMyVehicles: (...args: unknown[]) => fetchMyVehicles(...args),
}));
vi.mock('../../vehicleRequests', () => ({
    setActiveVehicleRequest: (...args: unknown[]) => setActiveVehicleRequest(...args),
    deleteVehicleRequest: (...args: unknown[]) => deleteVehicleRequest(...args),
}));

import CarsCard from '../CarsCard';

const tesla = {
    id: 'car-1',
    name: 'Tesla Model 3',
    connector_type: ['CCS2', 'Type2'],
    min_power: 11,
    batteryCapacity: 75,
    batteryPercent: 25,
    chargingStatus: 'IDLE',
    active: true,
};
const leaf = {
    id: 'car-2',
    name: 'Nissan Leaf',
    connector_type: ['CHAdeMO'],
    min_power: 0,
    batteryCapacity: 40,
    chargingStatus: 'IDLE',
    active: false,
};

function Elsewhere() {
    return <p>{`at ${useLocation().pathname}`}</p>;
}

const show = async (vehicles: unknown[]) => {
    fetchMyVehicles.mockResolvedValue({ ok: true, vehicles });
    const store = configureStore({
        reducer: { auth: authReducer },
        preloadedState: {
            auth: {
                isAuthenticated: true,
                email: 'a@b.test',
                userId: 'u1',
                name: null,
                region: null,
                role: null,
                cars: [],
                activeCarId: null,
                notice: null,
            } as AuthState,
        },
    });
    render(
        <Provider store={store}>
            <MemoryRouter initialEntries={['/profile']}>
                <Routes>
                    <Route path="/profile" element={<CarsCard />} />
                    <Route path="*" element={<Elsewhere />} />
                </Routes>
            </MemoryRouter>
        </Provider>
    );
    await act(async () => {});
};

const row = (name: string) => screen.getByText(name).closest('li') as HTMLElement;
const openMenu = (name: string) =>
    fireEvent.click(screen.getByRole('button', { name: `Options for ${name}` }));

describe('CarsCard', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        window.localStorage.clear();
    });
    afterEach(() => vi.useRealTimers());

    it('lists the cars and marks the one in use', async () => {
        await show([tesla, leaf]);
        expect(within(row('Tesla Model 3')).getByText('In use')).toBeInTheDocument();
        expect(within(row('Tesla Model 3')).getByText('Battery 25%')).toBeInTheDocument();
        expect(
            within(row('Tesla Model 3')).getByText('CCS2, Type2, 75 kWh, 11 kW or faster')
        ).toBeInTheDocument();
        expect(within(row('Nissan Leaf')).queryByText('In use')).not.toBeInTheDocument();
        // It has no battery level yet, and no minimum.
        expect(within(row('Nissan Leaf')).queryByText(/Battery/)).not.toBeInTheDocument();
        expect(within(row('Nissan Leaf')).getByText('CHAdeMO, 40 kWh')).toBeInTheDocument();
    });

    it('says how old the battery level is', async () => {
        const from = new Date(Date.now() - 50 * 3_600_000).toISOString();
        await show([{ ...tesla, lastBatteryUpdatedAt: from }]);
        expect(screen.getByText('Battery 25%, 2 days ago')).toBeInTheDocument();
    });

    // It was hidden in a menu, although it decides what the whole map shows.
    it('switches to another car with one visible button', async () => {
        setActiveVehicleRequest.mockResolvedValue({ ok: true });
        await show([tesla, leaf]);
        fireEvent.click(screen.getByRole('button', { name: 'Use this car' }));
        await waitFor(() =>
            expect(within(row('Nissan Leaf')).getByText('In use')).toBeInTheDocument()
        );
        expect(setActiveVehicleRequest).toHaveBeenCalledWith({ vehicleId: 'car-2' });
    });

    it('says so when switching did not work', async () => {
        setActiveVehicleRequest.mockResolvedValue({ ok: false, error: 'No connection.' });
        await show([tesla, leaf]);
        fireEvent.click(screen.getByRole('button', { name: 'Use this car' }));
        expect(await screen.findByText('No connection.')).toBeInTheDocument();
        expect(within(row('Tesla Model 3')).getByText('In use')).toBeInTheDocument();
    });

    it('opens the form to edit a car', async () => {
        await show([tesla]);
        openMenu('Tesla Model 3');
        fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
        expect(screen.getByText('at /profile/cars/car-1/edit')).toBeInTheDocument();
    });

    // One tap on "Remove" used to be enough to lose a car.
    it('asks before it removes a car', async () => {
        deleteVehicleRequest.mockResolvedValue({ ok: true });
        await show([tesla, leaf]);
        openMenu('Tesla Model 3');
        fireEvent.click(screen.getByRole('menuitem', { name: 'Remove' }));
        expect(deleteVehicleRequest).not.toHaveBeenCalled();

        const dialog = await screen.findByRole('dialog', { name: 'Remove Tesla Model 3?' });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));
        await waitFor(() => expect(screen.queryByText('Tesla Model 3')).not.toBeInTheDocument());
        expect(deleteVehicleRequest).toHaveBeenCalledWith({ vehicleId: 'car-1' });
        expect(within(row('Nissan Leaf')).getByText('In use')).toBeInTheDocument();
    });

    it('says why a car could not be removed', async () => {
        deleteVehicleRequest.mockResolvedValue({ ok: false, error: 'Vehicle not found.' });
        await show([tesla]);
        openMenu('Tesla Model 3');
        fireEvent.click(screen.getByRole('menuitem', { name: 'Remove' }));
        const dialog = await screen.findByRole('dialog');
        fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));
        expect(await within(dialog).findByText('Vehicle not found.')).toBeInTheDocument();
        expect(row('Tesla Model 3')).toBeInTheDocument();
    });

    it('does not let go of a car that is charging', async () => {
        await show([{ ...tesla, chargingStatus: 'CHARGING' }]);
        expect(within(row('Tesla Model 3')).getByText('Charging')).toBeInTheDocument();
        openMenu('Tesla Model 3');
        expect(
            screen.getByRole('menuitem', { name: 'Cannot be removed while charging' })
        ).toHaveAttribute('aria-disabled', 'true');
    });

    it('keeps the battery level of a charging car up to date', async () => {
        vi.useFakeTimers();
        await show([{ ...tesla, chargingStatus: 'CHARGING' }]);
        fetchMyVehicles.mockResolvedValue({
            ok: true,
            vehicles: [{ ...tesla, chargingStatus: 'IDLE', batteryPercent: 90 }],
        });
        await act(() => vi.advanceTimersByTimeAsync(60_000));
        expect(screen.getByText('Battery 90%')).toBeInTheDocument();

        // Nothing is charging any more, so there is nothing to ask for.
        const calls = fetchMyVehicles.mock.calls.length;
        await act(() => vi.advanceTimersByTimeAsync(120_000));
        expect(fetchMyVehicles).toHaveBeenCalledTimes(calls);
    });

    it('offers to add a car', async () => {
        await show([tesla]);
        fireEvent.click(screen.getByRole('button', { name: 'Add a car' }));
        expect(screen.getByText('at /profile/cars/new')).toBeInTheDocument();
    });

    // The form could be filled in completely before the server said no.
    it('says when the account holds as many cars as it can', async () => {
        await show([tesla, leaf, { ...leaf, id: 'car-3', name: 'Ioniq 5' }]);
        expect(screen.queryByRole('button', { name: 'Add a car' })).not.toBeInTheDocument();
        expect(screen.getByText('You can save up to 3 cars.')).toBeInTheDocument();
    });

    it('invites a driver without cars to add one', async () => {
        await show([]);
        expect(
            screen.getByText('Add your car to see which stations it can charge at.')
        ).toBeInTheDocument();
        expect(screen.queryByText(/the car in use/)).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Add a car' })).toBeInTheDocument();
    });
});
