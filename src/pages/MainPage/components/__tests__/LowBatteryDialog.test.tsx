import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchStations } from '../../../../api/stations';
import type { UserCar } from '../../../../features/auth/authSlice';
import type { Station } from '../../../../models/model';
import { saveNearbyStations } from '../../../../utils/nearbyStationsCache';
import LowBatteryDialog from '../LowBatteryDialog';

vi.mock('../../../../api/stations', () => ({ fetchStations: vi.fn() }));

const HERE = { lat: -6.2, lng: 106.8 };

const at = (name: string, km: number, patch: Partial<Station> = {}) =>
    ({
        id: name.toLowerCase(),
        name,
        address: 'Jl. Uji',
        source: { id: 1 },
        status: 'UNKNOWN',
        operator: 'PLN',
        lat: HERE.lat + km / 111.195,
        lng: HERE.lng,
        connectors: [{ type: 'CCS2', powerKW: 50, ports: 4 }],
        pricing: { currency: 'IDR', perKwh: 2500 },
        lastUpdatedISO: new Date().toISOString(),
        trustScore: null,
        trustSampleCount: 0,
        ...patch,
    }) as Station;

const CAR = {
    id: 'car-1',
    name: 'Ioniq 5',
    connectorTypes: ['CCS2'],
    minKW: 0,
    batteryPercent: 12,
    batteryCapacity: 60,
} as UserCar;

const STATIONS = [
    at('Dekat', 5),
    at('Terbukti', 10, { trustScore: 92, trustSampleCount: 9 }),
    at('Rusak', 15, { reportedBroken: true, trustSampleCount: 3 }),
    at('Jauh', 60),
];

const Where = () => <p>State: {JSON.stringify(useLocation().state)}</p>;
const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter>
        {children}
        <Where />
    </MemoryRouter>
);
const show = (patch: Partial<Parameters<typeof LowBatteryDialog>[0]> = {}) => {
    const props = {
        open: true,
        onClose: vi.fn(),
        car: CAR as UserCar | null,
        location: { loc: HERE, loading: false, error: null },
        onLocate: vi.fn(),
        ...patch,
    };
    const { rerender } = render(<LowBatteryDialog {...props} />, { wrapper });
    return { ...props, change: (next: object) => rerender(<LowBatteryDialog {...props} {...next} />) };
};

const range = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Range left' });
const type = (value: string) => fireEvent.change(range(), { target: { value } });
/** As above, with the number that the car's screen shows. */
const showWith = (km: string, patch?: Parameters<typeof show>[0]) => {
    const shown = show(patch);
    type(km);
    return shown;
};
const choice = (name: string) => screen.findByRole('region', { name });
const answer = (stations: Station[], savedAt?: number) =>
    vi.mocked(fetchStations).mockResolvedValue({ ok: true, stations, savedAt });

describe('LowBatteryDialog', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.mocked(fetchStations).mockReset();
        answer(STATIONS);
    });

    it('names the closest station, and the closest one that drivers report as working', async () => {
        showWith('40');
        const nearest = await choice('Closest');
        expect(nearest).toHaveTextContent('Dekat');
        expect(nearest).toHaveTextContent('About 7.0 km by road, 33 km left on arrival');
        expect(nearest).toHaveTextContent('PLN');
        // The others have a score or a count, so silence here would look like good news.
        expect(nearest).toHaveTextContent('Nobody has reported yet whether it works.');

        const proven = await choice('Closest that drivers report as working');
        expect(proven).toHaveTextContent('Terbukti');
        expect(proven).toHaveTextContent('92% works');
        expect(proven).not.toHaveTextContent('Nobody has reported');

        expect(screen.getByRole('status')).toHaveTextContent('3 stations within reach');
        expect(screen.getByRole('list', { name: 'Also within reach' })).toHaveTextContent(
            /Rusak.*21 km.*Reported as not working/,
        );
        expect(screen.queryByText('Jauh')).not.toBeInTheDocument();
    });

    it('leads there, and to its page', async () => {
        show();
        const nearest = within(await choice('Closest'));
        expect(nearest.getByRole('link', { name: 'Directions' })).toHaveAttribute(
            'href',
            '/station/dekat/route',
        );
        // Known here already, so that the next page needs no connection for it.
        fireEvent.click(nearest.getByRole('link', { name: 'Directions' }));
        expect(await screen.findByText(/^State:/)).toHaveTextContent(
            JSON.stringify({ to: { lat: STATIONS[0].lat, lng: STATIONS[0].lng, name: 'Dekat' } }),
        );
        expect(nearest.getByRole('link', { name: 'Dekat' })).toHaveAttribute('href', '/station/dekat');
    });

    it('leads there in Google Maps without a connection', async () => {
        const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
        show();
        const nearest = within(await choice('Closest'));
        expect(nearest.getByRole('link', { name: 'Open in Google Maps' })).toHaveAttribute(
            'href',
            `https://www.google.com/maps/dir/?api=1&destination=${STATIONS[0].lat},${STATIONS[0].lng}`,
        );
        online.mockRestore();
    });

    it('takes one station for both when the closest one works', async () => {
        answer([at('Terbukti', 5, { trustScore: 92, trustSampleCount: 9 })]);
        show();
        expect(await choice('Closest, and drivers report it as working')).toHaveTextContent('Terbukti');
        expect(screen.getAllByRole('region')).toHaveLength(1);
    });

    it('looks around the person, for what is there right now', async () => {
        show();
        await choice('Closest');
        expect(fetchStations).toHaveBeenCalledTimes(1);
        expect(fetchStations).toHaveBeenCalledWith(
            expect.objectContaining({ ...HERE, kind: 'real', radiusKm: 100, fresh: true, connectorTypes: 'CCS2' }),
        );
    });

    it('asks for every plug when it is not known which one fits', async () => {
        show({ car: null });
        await choice('Closest');
        expect(fetchStations).toHaveBeenCalledTimes(1);
        expect(fetchStations).toHaveBeenCalledWith(expect.objectContaining({ connectorTypes: '' }));
    });

    // The cars of somebody who just opened the app are still on their way.
    it('asks again once it is known which plug fits', async () => {
        const { change } = show({ car: null });
        await choice('Closest');
        change({ car: { ...CAR, connectorTypes: ['CHAdeMO'] } });
        await waitFor(() =>
            expect(fetchStations).toHaveBeenLastCalledWith(
                expect.objectContaining({ connectorTypes: 'CHAdeMO' }),
            ),
        );
    });

    it('says which one drivers could not charge at this week, and what is closest apart from it', async () => {
        answer([at('Rusak', 5, { reportedBroken: true, trustSampleCount: 3 }), at('Lain', 8)]);
        showWith('40');
        expect(
            await choice('Closest, apart from what is reported as not working'),
        ).toHaveTextContent('Lain');
        expect(screen.getByRole('list', { name: 'Also within reach' })).toHaveTextContent(
            /Rusak.*Reported as not working/,
        );
        expect(screen.queryByRole('region', { name: 'Closest' })).not.toBeInTheDocument();
    });

    it('does not call one that works the closest when it is not', async () => {
        answer([STATIONS[2], at('Terbukti', 20, { trustScore: 92, trustSampleCount: 9 })]);
        showWith('40');
        expect(await choice('Closest that drivers report as working')).toHaveTextContent('Terbukti');
        expect(screen.getAllByRole('region')).toHaveLength(1);
    });

    describe('how far the car still gets', () => {
        // The app does not know. What it has is the level of the last time somebody charged
        // here, less a drain that it makes up.
        it.each([
            ['a guest', null],
            ['a car', CAR],
        ])('is asked of %s, who sees the closest ones meanwhile', async (_, car) => {
            show({ car });
            const nearest = await choice('Closest');
            expect(range()).toHaveValue('');
            expect(range()).toHaveAccessibleDescription(/number on the car's screen/);
            expect(nearest).toHaveTextContent('About 7.0 km by road');
            expect(nearest).not.toHaveTextContent('left on arrival');
            // Nothing is within reach as long as nobody knows how far that is.
            expect(screen.getByRole('status')).toHaveTextContent(
                '4 stations that fit. Which ones are within reach is not known yet.',
            );
            expect(screen.getByRole('list', { name: 'More stations' })).toHaveTextContent('Jauh');
            expect(screen.queryByText(/within reach$/)).not.toBeInTheDocument();
        });

        it('leaves out what is too far', async () => {
            show();
            await choice('Closest');
            type('8');
            expect(screen.getByRole('status')).toHaveTextContent('1 station within reach');
            expect(await choice('Closest')).toHaveTextContent('1.0 km left on arrival');
            expect(screen.queryByText('Terbukti')).not.toBeInTheDocument();
            // Asked once. What is around does not change with the number.
            expect(fetchStations).toHaveBeenCalledTimes(1);
        });

        it.each(['jauh', '-5', '2001'])('cannot be %s', async (value) => {
            show();
            await choice('Closest');
            type(value);
            expect(range()).toBeInvalid();
            expect(range()).toHaveAccessibleDescription('Enter a number of km, such as 40.');
            expect(await choice('Closest')).not.toHaveTextContent('left on arrival');
            expect(screen.getByRole('status')).toHaveTextContent('not known yet');
        });

        it.each(['0', '2000', '12,5'])('can be %s', async (value) => {
            show();
            await choice('Closest');
            type(value);
            expect(range()).toBeValid();
            expect(screen.getByRole('status')).not.toHaveTextContent('not known yet');
        });
    });

    it('names the closest one when nothing is within reach', async () => {
        show();
        await choice('Closest');
        type('5');
        expect(screen.getByRole('status')).toHaveTextContent('No station that fits is within 5 km.');
        const closest = await choice('Closest');
        expect(closest).toHaveTextContent('Dekat');
        expect(closest).toHaveTextContent('About 7.0 km by road, 2.0 km more than you have left');
        expect(screen.getAllByRole('region')).toHaveLength(1);
    });

    it('names a broken one that is closest too, next to the closest one that may work', async () => {
        answer([at('Lain', 57), at('Rusak', 4, { reportedBroken: true, trustSampleCount: 3 })]);
        showWith('5');
        expect(await choice('Closest')).toHaveTextContent(
            /Rusak.*600 m more than you have left.*Reported as not working/,
        );
        expect(
            await choice('Closest, apart from what is reported as not working'),
        ).toHaveTextContent('Lain');
    });

    it('says so when everything within reach is reported', async () => {
        answer([STATIONS[2]]);
        showWith('40');
        expect(await screen.findByText('All of them are reported as not working.')).toBeInTheDocument();
        expect(screen.getByRole('list', { name: 'Also within reach' })).toHaveTextContent('Rusak');
    });

    // It looked further than the number that they typed.
    it.each(['', '40'])('says so when there is nothing at all, with "%s" km left', async (km) => {
        answer([]);
        showWith(km);
        expect(await screen.findByText('No station that fits is within 100 km.')).toBeInTheDocument();
    });

    // The driver has to know before leaving, because there may be no second try.
    it('says whose data it is', async () => {
        showWith('100');
        expect(await screen.findByRole('link', { name: 'Open Charge Map' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'CC BY 4.0' })).toBeInTheDocument();
    });

    it('says once that nobody knows which ports are free', async () => {
        showWith('40');
        await choice('Closest');
        expect(
            screen.getAllByText('Which ports are free is not known here. The app of the operator usually shows it.'),
        ).toHaveLength(1);
        expect(screen.queryByText(/ports free|Full/)).not.toBeInTheDocument();
    });

    describe('without a connection', () => {
        beforeEach(() => {
            vi.mocked(fetchStations).mockResolvedValue({ ok: false, stations: [], error: 'offline' });
        });

        it('uses the stations that were saved, and says how old they are', async () => {
            saveNearbyStations('real', HERE, 20, STATIONS);
            show();
            expect(await choice('Closest')).toHaveTextContent('Dekat');
            expect(screen.getByRole('alert')).toHaveTextContent(/saved just now/i);
        });

        // The list is of wherever the map was last, which can be another city.
        it('does not take what is missing in that list for something that is not there', async () => {
            saveNearbyStations('real', { lat: -6.9, lng: 107.6 }, 20, [at('Bandung', 0, { lat: -6.9, lng: 107.6 })]);
            showWith('40');
            expect(
                await screen.findByText('The saved list has no station that fits within 40 km.'),
            ).toBeInTheDocument();
            expect(screen.getByRole('alert')).toHaveTextContent('may not have every station around here');
        });

        it('offers another try when there are none, and never a sample', async () => {
            saveNearbyStations('sample', HERE, 20, STATIONS);
            show();
            const again = await screen.findByRole('button', { name: 'Try again' });
            answer(STATIONS);
            fireEvent.click(again);
            expect(await choice('Closest')).toHaveTextContent('Dekat');
        });
    });

    it('says how old a list from the service worker is', async () => {
        answer(STATIONS, Date.now() - 3 * 3_600_000);
        show();
        await choice('Closest');
        expect(screen.getByRole('alert')).toHaveTextContent('3 hours ago');
    });

    describe('while it is not known where the person is', () => {
        it('waits for that', () => {
            show({ location: { loc: null, loading: true, error: null } });
            expect(screen.getByRole('status')).toHaveTextContent('Finding out where you are…');
            expect(fetchStations).not.toHaveBeenCalled();
        });

        it('says what went wrong, and can try again', async () => {
            const { onLocate, change } = show({
                location: { loc: null, loading: false, error: 'Your location could not be read.' },
            });
            expect(screen.getByText('Your location could not be read.')).toBeInTheDocument();
            fireEvent.click(screen.getByRole('button', { name: 'Use my location' }));
            expect(onLocate).toHaveBeenCalled();

            change({ location: { loc: HERE, loading: false, error: null } });
            expect(await choice('Closest')).toHaveTextContent('Dekat');
        });
    });

    it('says so when it starts from where they were before', async () => {
        show({ location: { loc: HERE, loading: false, error: 'Your location could not be read.' } });
        await choice('Closest');
        expect(screen.getByRole('alert')).toHaveTextContent('this starts from where you were before');
    });

    it('asks nothing while it is closed', async () => {
        const { change, onClose } = show({ open: false });
        expect(fetchStations).not.toHaveBeenCalled();
        change({ open: true });
        await choice('Closest');
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));
        await waitFor(() => expect(onClose).toHaveBeenCalled());
    });
});
