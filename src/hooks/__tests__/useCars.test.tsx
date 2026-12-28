import { configureStore } from '@reduxjs/toolkit';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import authReducer, { type AuthState, type UserCar } from '../../features/auth/authSlice';

const fetchMyVehicles = vi.fn();
vi.mock('../../api/vehicles', () => ({
    fetchMyVehicles: (...args: unknown[]) => fetchMyVehicles(...args),
}));

const setActiveVehicleRequest = vi.fn();
const deleteVehicleRequest = vi.fn();
vi.mock('../../pages/Profile/vehicleRequests', () => ({
    setActiveVehicleRequest: (...args: unknown[]) => setActiveVehicleRequest(...args),
    deleteVehicleRequest: (...args: unknown[]) => deleteVehicleRequest(...args),
}));

import { useCars } from '../useCars';

const vehicle = (id: string, over: Record<string, unknown> = {}) => ({
    id,
    name: `Car ${id}`,
    connector_type: ['CCS2'],
    min_power: 11,
    batteryCapacity: 60,
    chargingStatus: 'IDLE',
    active: false,
    ...over,
});

const setup = ({ signedIn = true, cars = [] as UserCar[] } = {}) => {
    const store = configureStore({
        reducer: { auth: authReducer },
        preloadedState: {
            auth: {
                isAuthenticated: signedIn,
                email: 'a@b.test',
                userId: 'u1',
                name: null,
                region: null,
                role: null,
                cars,
                activeCarId: cars[0]?.id ?? null,
            } as AuthState,
        },
    });
    const wrapper = ({ children }: { children: ReactNode }) => (
        <Provider store={store}>{children}</Provider>
    );
    return { store, ...renderHook(() => useCars(), { wrapper }) };
};

const known = {
    id: 'old',
    name: 'Old',
    connectorTypes: ['CCS2'],
    minKW: 0,
    chargingStatus: 'CHARGING',
} as UserCar;

describe('useCars', () => {
    beforeEach(() => {
        fetchMyVehicles.mockReset();
        window.localStorage.clear();
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    // Only the profile page used to load them, so someone signing in on a new phone
    // was told to add a car they already had.
    it("loads the account's cars from the server", async () => {
        fetchMyVehicles.mockResolvedValue({
            ok: true,
            vehicles: [vehicle('v1'), vehicle('v2', { active: true })],
        });
        const { result, store } = setup();
        expect(result.current.loading).toBe(true);

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.cars.map((car) => car.id)).toEqual(['v1', 'v2']);
        expect(store.getState().auth.activeCarId).toBe('v2');
        expect(window.localStorage.getItem('cf_active_car_id')).toBe('v2');
    });

    // The browser kept "charging" from a session that had ended elsewhere, and the
    // app refused to start a new one.
    it('replaces what the browser remembered with what the server says', async () => {
        fetchMyVehicles.mockResolvedValue({ ok: true, vehicles: [vehicle('old')] });
        const { result } = setup({ cars: [known] });
        expect(result.current.loading).toBe(false);

        await waitFor(() =>
            expect(result.current.cars[0].chargingStatus).toBe('IDLE')
        );
    });

    it('keeps the cars it has when the request fails', async () => {
        fetchMyVehicles.mockResolvedValue({ ok: false, vehicles: [] });
        const { result } = setup({ cars: [known] });
        await act(async () => {});
        expect(result.current.cars.map((car) => car.id)).toEqual(['old']);
        expect(result.current.loading).toBe(false);
    });

    it('asks nothing for a visitor who is not signed in', async () => {
        const { result } = setup({ signedIn: false });
        await act(async () => {});
        expect(fetchMyVehicles).not.toHaveBeenCalled();
        expect(result.current.loading).toBe(false);
    });

    it('can be refreshed on demand', async () => {
        fetchMyVehicles.mockResolvedValue({ ok: true, vehicles: [vehicle('v1')] });
        const { result } = setup();
        await waitFor(() => expect(result.current.cars).toHaveLength(1));
        fetchMyVehicles.mockResolvedValue({
            ok: true,
            vehicles: [vehicle('v1', { batteryPercent: 90 })],
        });
        await act(() => result.current.refresh());
        expect(result.current.cars[0].batteryPercent).toBe(90);
    });

    // A session elsewhere kept "Start charging" switched off until the page was reloaded.
    it('keeps asking while a car charges, and stops when it is done', async () => {
        vi.useFakeTimers();
        fetchMyVehicles.mockResolvedValue({
            ok: true,
            vehicles: [vehicle('v1', { chargingStatus: 'CHARGING' })],
        });
        const { result } = setup();
        await act(() => vi.advanceTimersByTimeAsync(0));
        fetchMyVehicles.mockResolvedValue({ ok: true, vehicles: [vehicle('v1')] });
        await act(() => vi.advanceTimersByTimeAsync(60_000));
        expect(result.current.cars[0].chargingStatus).toBe('IDLE');
        const calls = fetchMyVehicles.mock.calls.length;
        await act(() => vi.advanceTimersByTimeAsync(300_000));
        expect(fetchMyVehicles).toHaveBeenCalledTimes(calls);
    });

    // A phone stops the clock of a page while somebody is in another app.
    it('asks at once when somebody comes back while a car charges', async () => {
        const charging = { ok: true, vehicles: [vehicle('v1', { chargingStatus: 'CHARGING' })] };
        fetchMyVehicles.mockResolvedValue(charging);
        const { result, unmount } = setup();
        await waitFor(() => expect(result.current.cars[0]?.chargingStatus).toBe('CHARGING'));
        const show = (hidden: boolean) => {
            vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden);
            return act(async () => void document.dispatchEvent(new Event('visibilitychange')));
        };
        await show(true);
        expect(fetchMyVehicles).toHaveBeenCalledTimes(1);
        fetchMyVehicles.mockResolvedValue({ ok: true, vehicles: [vehicle('v1')] });
        await show(false);
        expect(result.current.cars[0].chargingStatus).toBe('IDLE');

        await show(false);
        expect(fetchMyVehicles).toHaveBeenCalledTimes(2);
        unmount();
    });

    describe('changing them', () => {
        const names = (cars: UserCar[]) => cars.map((car) => car.id);

        const loaded = async () => {
            fetchMyVehicles.mockResolvedValue({
                ok: true,
                vehicles: [vehicle('v1', { active: true }), vehicle('v2')],
            });
            const view = setup();
            await waitFor(() => expect(view.result.current.cars).toHaveLength(2));
            return view;
        };

        // The map only changed it in the browser, so the next page that asked the
        // server put the old car back.
        it('switches the car on the server too, and on screen at once', async () => {
            const { result } = await loaded();
            let answer: (value: unknown) => void = () => {};
            setActiveVehicleRequest.mockReturnValue(new Promise((done) => (answer = done)));

            let saved: Promise<string | null> = Promise.resolve(null);
            act(() => {
                saved = result.current.setActive('v2');
            });
            expect(result.current.activeCar?.id).toBe('v2');
            expect(setActiveVehicleRequest).toHaveBeenCalledWith({ vehicleId: 'v2' });

            await act(async () => {
                answer({ ok: true });
                expect(await saved).toBeNull();
            });
            expect(window.localStorage.getItem('cf_active_car_id')).toBe('v2');
        });

        it('goes back to the previous car when that fails, and says why', async () => {
            const { result } = await loaded();
            setActiveVehicleRequest.mockResolvedValue({ ok: false, error: 'No connection.' });
            await act(async () => {
                expect(await result.current.setActive('v2')).toBe('No connection.');
            });
            expect(result.current.activeCar?.id).toBe('v1');
            expect(window.localStorage.getItem('cf_active_car_id')).toBe('v1');
        });

        const later = () => {
            let answer: (value: unknown) => void = () => {};
            const promise = new Promise((done) => (answer = done));
            return { promise, answer: (value: unknown) => act(async () => answer(value)) };
        };

        // The list that was still on its way knew only the previous choice.
        it('ignores a list that was asked for before the switch', async () => {
            const { result } = await loaded();
            const list = later();
            fetchMyVehicles.mockReturnValue(list.promise);
            act(() => void result.current.refresh());
            setActiveVehicleRequest.mockResolvedValue({ ok: true });
            await act(() => result.current.setActive('v2'));

            await list.answer({
                ok: true,
                vehicles: [vehicle('v1', { active: true }), vehicle('v2')],
            });
            expect(result.current.activeCar?.id).toBe('v2');
            expect(window.localStorage.getItem('cf_active_car_id')).toBe('v2');
        });

        it('ignores a list that was asked for while the server was switching', async () => {
            const { result } = await loaded();
            const saving = later();
            setActiveVehicleRequest.mockReturnValue(saving.promise);
            act(() => void result.current.setActive('v2'));
            // Answered at once, from before the switch.
            await act(() => result.current.refresh());
            await saving.answer({ ok: true });
            expect(result.current.activeCar?.id).toBe('v2');
        });

        it('lets a late failure undo only its own switch', async () => {
            const { result } = await loaded();
            const first = later();
            setActiveVehicleRequest
                .mockReturnValueOnce(first.promise)
                .mockResolvedValue({ ok: true });
            act(() => void result.current.setActive('v2'));
            await act(() => result.current.setActive('v1'));
            await act(() => result.current.setActive('v2'));
            await first.answer({ ok: false });
            expect(result.current.activeCar?.id).toBe('v2');
        });

        // The next person on this device started with the previous one's cars.
        it('leaves nothing behind for whoever signs in next', async () => {
            window.localStorage.setItem('cf_auth_token', 'first');
            const { result } = await loaded();
            const list = later();
            const saving = later();
            fetchMyVehicles.mockReturnValue(list.promise);
            setActiveVehicleRequest.mockReturnValue(saving.promise);
            act(() => {
                void result.current.refresh();
                void result.current.setActive('v2');
            });
            window.localStorage.clear();
            await saving.answer({ ok: false });
            await list.answer({ ok: true, vehicles: [vehicle('v1')] });
            expect(window.localStorage).toHaveLength(0);
        });

        it('drops a removed car and moves on to another one', async () => {
            const { result } = await loaded();
            deleteVehicleRequest.mockResolvedValue({ ok: true });
            await act(async () => {
                expect(await result.current.remove('v1')).toBeNull();
            });
            expect(names(result.current.cars)).toEqual(['v2']);
            expect(result.current.activeCar?.id).toBe('v2');
            expect(JSON.parse(window.localStorage.getItem('cf_user_cars') ?? '[]')).toHaveLength(1);
        });

        it('keeps a car that could not be removed, and says why', async () => {
            const { result } = await loaded();
            deleteVehicleRequest.mockResolvedValue({ ok: false, error: 'Car not found.' });
            await act(async () => {
                expect(await result.current.remove('v1')).toBe('Car not found.');
            });
            expect(names(result.current.cars)).toEqual(['v1', 'v2']);
        });
    });
});
