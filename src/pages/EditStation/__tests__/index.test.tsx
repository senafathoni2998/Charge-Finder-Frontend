import { act, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchStationById = vi.fn();
const fetchStationAvailability = vi.fn();
vi.mock('../../../api/stations', () => ({
    fetchStationById: (...args: unknown[]) => fetchStationById(...args),
    fetchStationAvailability: (...args: unknown[]) => fetchStationAvailability(...args),
}));
const updateStation = vi.fn();
vi.mock('../../../api/adminStations', () => ({
    updateStation: (...args: unknown[]) => updateStation(...args),
}));
vi.mock('../../../api/geocode', () => ({
    reverseGeocode: vi.fn(async () => ({ ok: true, address: 'Somewhere else' })),
    searchPlaces: vi.fn(),
}));
vi.mock('../../AddStation/components/LocationPickerMap', () => ({
    default: ({ onPick }: { onPick: (lat: number, lng: number) => void }) => (
        <button type="button" onClick={() => onPick(-6.2, 106.9)}>
            Tap the map
        </button>
    ),
}));
const photo = new File(['x'], 'photo.jpg', { type: 'image/jpeg' });
vi.mock('../../../utils/photo', () => ({ shrinkPhoto: vi.fn(async () => photo) }));

import EditStationPage from '../index';

const plaza = {
    id: 's1',
    name: 'Central Plaza',
    address: 'Jl. MH Thamrin, Jakarta',
    status: 'AVAILABLE',
    lat: -6.1868,
    lng: 106.823,
    connectors: [{ type: 'CCS2', powerKW: 150, ports: 4, availablePorts: 3 }],
    photos: [{ label: 'Front', gradient: 'linear-gradient(red, blue)' }],
    pricing: {
        currency: 'IDR',
        perKwh: 2500,
        fastPerKwh: 3000,
        ultraFastPerKwh: 3500,
        perMinute: 150,
        parkingFee: 'Gratis 1 jam',
    },
    amenities: ['Toilet', 'Kopi'],
    notes: 'Lantai P2',
    lastUpdatedISO: '2026-12-24T10:00:00Z',
    featuredImage: '/uploads/plaza.jpg',
};

function Admin() {
    return <p>Admin page: {JSON.stringify(useLocation().state)}</p>;
}
const open = async () => {
    render(
        <RouterProvider
            router={createMemoryRouter(
                [
                    { path: '/admin/stations/:stationId/edit', Component: EditStationPage },
                    { path: '/admin', Component: Admin },
                    { path: '/station/:id', element: <p>Page of the station</p> },
                ],
                { initialEntries: ['/admin/stations/s1/edit'] }
            )}
        />
    );
    await act(async () => {});
};
const show = async (station: unknown = plaza) => {
    fetchStationById.mockResolvedValue({ ok: !!station, station });
    await open();
};
// Looking things up by role takes seconds in a form of this size.
const field = (name: string) =>
    screen.getByLabelText<HTMLInputElement>(name, { selector: 'input, textarea' });
const press = async (name: string) => {
    await act(async () => {
        fireEvent.click(screen.getByText(name, { selector: 'button' }));
    });
};
const type = (name: string, value: string) => {
    fireEvent.change(field(name), { target: { value } });
    fireEvent.blur(field(name));
};
const save = () => press('Update station');
/** What the server is asked to change, apart from the time. */
const sent = () => {
    const { lastUpdatedISO, ...changes } = updateStation.mock.lastCall?.[1] ?? {};
    expect(lastUpdatedISO).toEqual(expect.any(String));
    return changes;
};

describe('EditStationPage', () => {
    const freeNow = (availablePorts: number) =>
        fetchStationAvailability.mockResolvedValue({
            ok: true,
            availability: { connectors: [{ ...plaza.connectors[0], availablePorts }] },
        });

    beforeEach(() => {
        vi.clearAllMocks();
        updateStation.mockResolvedValue({ ok: true });
        freeNow(3);
        URL.createObjectURL = vi.fn(() => 'blob:preview');
        URL.revokeObjectURL = vi.fn();
    });

    // The server would refuse whatever is changed here.
    it('has no form for a station that is really there', async () => {
        await show({ ...plaza, source: { id: 480111 }, status: 'UNKNOWN' });
        expect(screen.getByText('Page of the station')).toBeInTheDocument();
    });

    it('starts with what is known about the station', async () => {
        await show();
        expect(fetchStationById).toHaveBeenCalledWith(
            's1',
            expect.objectContaining({ fresh: true })
        );
        expect(field('Station name')).toHaveValue('Central Plaza');
        expect(field('Find a place or coordinates')).toHaveValue('-6.1868, 106.8230');
        expect(field('Address')).toHaveValue('Jl. MH Thamrin, Jakarta');
        expect(field('Free ports')).toHaveValue(3);
        expect(field('Price per kWh')).toHaveValue('2,500');
        expect(field('Parking')).toHaveValue('Gratis 1 jam');
        expect(field('Amenities')).toHaveValue('Toilet, Kopi');
        expect(screen.queryByLabelText('Currency')).not.toBeInTheDocument();
        expect(screen.getByAltText('Photo of the station')).toHaveAttribute(
            'src',
            expect.stringContaining('/uploads/plaza.jpg')
        );
    });

    // The number of free ports goes up and down while people charge. It was sent along
    // with every change, and put back to what it was when the page was opened.
    it('sends only what was changed', async () => {
        await show();
        type('Station name', 'Central Plaza Thamrin');
        await save();
        expect(updateStation.mock.lastCall?.[0]).toBe('s1');
        expect(sent()).toEqual({ name: 'Central Plaza Thamrin' });
        expect(fetchStationAvailability).not.toHaveBeenCalled();
        expect(
            screen.getByText('Admin page: {"saved":"Central Plaza Thamrin"}')
        ).toBeInTheDocument();
    });

    // The connectors go in one piece, with the number of free ports from when the page
    // was opened. Whoever had plugged in since was forgotten, and the count stayed wrong.
    it('does not touch the free ports when only something else about them changed', async () => {
        await show();
        freeNow(1);
        type('Power (kW)', '200');
        await save();
        expect(sent()).toEqual({
            connectors: [{ type: 'CCS2', powerKW: 200, ports: 4, availablePorts: 1 }],
        });
    });

    it('sends the number of free ports that somebody typed', async () => {
        await show();
        freeNow(1);
        type('Free ports', '4');
        await save();
        expect(sent().connectors[0].availablePorts).toBe(4);
    });

    // A guess would be stored as the truth.
    // One of the four was taken, so the two new ones counted as taken as well. They stayed
    // that way: nothing ever adds a free port by itself.
    it('counts ports that are added as free', async () => {
        await show();
        type('Ports', '6');
        expect(field('Free ports')).toHaveValue(5);
        await save();
        expect(sent().connectors[0]).toMatchObject({ ports: 6, availablePorts: 5 });
    });

    it('counts ports that are taken away as free ones first', async () => {
        await show();
        for (const ports of ['', '1', '2']) type('Ports', ports);
        expect(field('Free ports')).toHaveValue(1);
    });

    it('does not save the connectors without knowing how many are free', async () => {
        await show();
        fetchStationAvailability.mockResolvedValue({
            ok: false,
            availability: null,
            error: 'No connection.',
        });
        type('Power (kW)', '200');
        await save();
        expect(screen.getByRole('alert')).toHaveTextContent('No connection.');
        expect(updateStation).not.toHaveBeenCalled();
    });

    it('keeps the address when the pin is moved', async () => {
        await show();
        await press('Tap the map');
        await save();
        expect(sent()).toEqual({ lat: -6.2, lng: 106.9 });
    });

    // The server keeps whatever is left out, so an emptied field came back.
    it('can empty the notes and the prices that are optional', async () => {
        await show();
        type('Notes', '');
        for (const name of ['Per minute', 'Parking', 'Fast, per kWh', 'Ultra fast, per kWh']) {
            type(name, '');
        }
        type('Price per kWh', '2.600');
        await save();
        expect(sent()).toEqual({
            notes: '',
            pricing: {
                currency: 'IDR',
                perKwh: 2600,
                perMinute: null,
                parkingFee: '',
                fastPerKwh: null,
                ultraFastPerKwh: null,
            },
        });
    });

    // A faster price that is the same as the normal one says nothing. Left in the form it
    // would stay behind when the normal price goes up.
    it('leaves out a faster price that is no different', async () => {
        const pricing = { currency: 'IDR', perKwh: 2500, fastPerKwh: 2500, ultraFastPerKwh: 2500 };
        await show({ ...plaza, pricing });
        expect(field('Fast, per kWh')).toHaveValue('');
        expect(field('Ultra fast, per kWh')).toHaveValue('');
        type('Price per kWh', '2.800');
        await save();
        expect(sent()).toEqual({
            pricing: { currency: 'IDR', perKwh: 2800, fastPerKwh: null, ultraFastPerKwh: null },
        });
    });

    // Tickets are only sold in rupiah.
    it('offers rupiah to a station with another currency', async () => {
        await show({ ...plaza, pricing: { currency: 'USD', perKwh: 0.3 } });
        expect(screen.getByText('Tickets can only be bought in IDR.')).toBeInTheDocument();
        fireEvent.mouseDown(screen.getByLabelText('Currency'));
        fireEvent.click(screen.getByText('IDR', { selector: '[role=option]' }));
        type('Price per kWh', '4.500');
        await save();
        expect(sent()).toEqual({ pricing: { currency: 'IDR', perKwh: 4500 } });
    });

    it('can replace the photo or take it away', async () => {
        await show();
        await act(async () => {
            fireEvent.change(screen.getByLabelText('Change photo'), { target: { files: [photo] } });
        });
        expect(screen.getByAltText('Photo of the station')).toHaveAttribute(
            'src',
            'blob:preview'
        );
        await save();
        expect(updateStation.mock.lastCall?.[2]).toEqual({
            image: photo,
            removeFeaturedImage: false,
        });
    });

    it('can take the photo away', async () => {
        await show();
        await press('Remove photo');
        expect(screen.queryByAltText('Photo of the station')).not.toBeInTheDocument();
        await save();
        expect(updateStation.mock.lastCall?.[2]).toEqual({
            image: null,
            removeFeaturedImage: true,
        });
    });

    it('stays when the server says no', async () => {
        updateStation.mockResolvedValue({ ok: false, error: 'Not now.' });
        await show();
        await save();
        expect(screen.getByRole('alert')).toHaveTextContent('Not now.');
    });

    it('can try again when the station does not load', async () => {
        fetchStationById.mockResolvedValue({ ok: false, station: null, error: 'No connection.' });
        await open();
        expect(screen.getByRole('alert')).toHaveTextContent('No connection.');
        fetchStationById.mockResolvedValue({ ok: true, station: plaza });
        await press('Retry');
        expect(field('Station name')).toHaveValue('Central Plaza');
    });

    it('says when there is no such station', async () => {
        await show(null);
        expect(screen.getByText('Station not found.')).toBeInTheDocument();
        await press('Back to admin');
        expect(screen.getByText(/Admin page/)).toBeInTheDocument();
    });
});
