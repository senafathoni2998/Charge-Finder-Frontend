import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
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
        status: 'AVAILABLE',
        lat: HERE.lat + km / 111.195,
        lng: HERE.lng,
        connectors: [{ type: 'CCS2', powerKW: 50, ports: 4, availablePorts: 3 }],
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
    at('Penuh', 15, { connectors: [{ type: 'CCS2', powerKW: 50, ports: 2, availablePorts: 0 }] }),
    at('Jauh', 60),
];

const show = (patch: Partial<Parameters<typeof LowBatteryDialog>[0]> = {}) => {
    const props = {
        open: true,
        onClose: vi.fn(),
        car: CAR as UserCar | null,
        location: { loc: HERE, loading: false, error: null },
        onLocate: vi.fn(),
        ...patch,
    };
    const { rerender } = render(<LowBatteryDialog {...props} />, { wrapper: MemoryRouter });
    return { ...props, change: (next: object) => rerender(<LowBatteryDialog {...props} {...next} />) };
};

const range = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Range left' });
const type = (value: string) => fireEvent.change(range(), { target: { value } });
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
        show();
        const nearest = await choice('Closest');
        expect(nearest).toHaveTextContent('Dekat');
        expect(nearest).toHaveTextContent('About 7.0 km by road, 33 km left on arrival');
        expect(nearest).toHaveTextContent('3 of 4 ports free');
        // The others have a score or a count, so silence here would look like good news.
        expect(nearest).toHaveTextContent('Nobody has reported yet whether it works.');

        const proven = await choice('Closest that drivers report as working');
        expect(proven).toHaveTextContent('Terbukti');
        expect(proven).toHaveTextContent('92% works');
        expect(proven).not.toHaveTextContent('Nobody has reported');

        expect(screen.getByRole('status')).toHaveTextContent('3 stations within reach');
        expect(screen.getByRole('list', { name: 'Also within reach' })).toHaveTextContent(/Penuh.*21 km.*Full/);
        expect(screen.queryByText('Jauh')).not.toBeInTheDocument();
    });

    it('leads there, in Google Maps and in the app', async () => {
        show();
        const nearest = within(await choice('Closest'));
        expect(nearest.getByRole('link', { name: 'Open in Google Maps' })).toHaveAttribute(
            'href',
            `https://www.google.com/maps/dir/?api=1&destination=${STATIONS[0].lat},${STATIONS[0].lng}`,
        );
        expect(nearest.getByRole('link', { name: 'Dekat' })).toHaveAttribute('href', '/station/dekat');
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
            expect.objectContaining({ ...HERE, radiusKm: 100, fresh: true }),
        );
    });

    describe('how far the car still gets', () => {
        it('starts as an estimate that says where it comes from, and can be changed', async () => {
            show();
            await choice('Closest');
            expect(range()).toHaveValue('40');
            expect(range()).toHaveAccessibleDescription(/Ioniq 5.*12%/);

            type('8');
            expect(screen.getByRole('status')).toHaveTextContent('1 station within reach');
            expect(await choice('Closest')).toHaveTextContent('1.0 km left on arrival');
            expect(screen.queryByText('Terbukti')).not.toBeInTheDocument();
            // Asked once. What is around does not change with the number.
            expect(fetchStations).toHaveBeenCalledTimes(1);
        });

        it.each([
            ['a guest', null],
            ['a car without a known battery', { ...CAR, batteryPercent: null }],
        ])('is asked for with %s, who sees the closest ones meanwhile', async (_, car) => {
            show({ car });
            const nearest = await choice('Closest');
            expect(range()).toHaveValue('');
            expect(range()).toHaveAccessibleDescription(/number on the car's screen/);
            expect(nearest).toHaveTextContent('About 7.0 km by road');
            expect(nearest).not.toHaveTextContent('left on arrival');

            type('8');
            expect(nearest).toHaveTextContent('1.0 km left on arrival');
        });

        it('has to be a number', async () => {
            show();
            await choice('Closest');
            type('jauh');
            expect(range()).toBeInvalid();
            expect(range()).toHaveAccessibleDescription('Enter a number of km, such as 40.');
            expect(await choice('Closest')).not.toHaveTextContent('left on arrival');
        });
    });

    it('names the closest one when nothing is within reach', async () => {
        show();
        await choice('Closest');
        type('5');
        expect(screen.getByRole('status')).toHaveTextContent('No station that fits is within 5 km.');
        const closest = await choice('The closest one');
        expect(closest).toHaveTextContent('Dekat');
        expect(closest).toHaveTextContent('About 7.0 km by road, 2.0 km more than you have left');
    });

    it('says so when everything within reach is full', async () => {
        answer([STATIONS[2]]);
        show();
        expect(
            await screen.findByText('The stations within reach are full, or often reported as broken.'),
        ).toBeInTheDocument();
        expect(screen.getByRole('list', { name: 'Also within reach' })).toHaveTextContent('Penuh');
    });

    it('says so when there is nothing at all', async () => {
        answer([]);
        show();
        expect(await screen.findByText('No station that fits is within 100 km.')).toBeInTheDocument();
    });

    describe('without a connection', () => {
        beforeEach(() => {
            vi.mocked(fetchStations).mockResolvedValue({ ok: false, stations: [], error: 'offline' });
        });

        it('uses the stations that were saved, and says how old they are', async () => {
            saveNearbyStations(HERE, 20, STATIONS);
            show();
            expect(await choice('Closest')).toHaveTextContent('Dekat');
            expect(screen.getByRole('alert')).toHaveTextContent(/saved just now/i);
        });

        it('offers another try when there are none', async () => {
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
