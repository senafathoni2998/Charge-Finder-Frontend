import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const createStation = vi.fn();
vi.mock('../../../api/adminStations', () => ({
    createStation: (...args: unknown[]) => createStation(...args),
}));
const reverseGeocode = vi.fn();
const searchPlaces = vi.fn();
vi.mock('../../../api/geocode', () => ({
    reverseGeocode: (...args: unknown[]) => reverseGeocode(...args),
    searchPlaces: (...args: unknown[]) => searchPlaces(...args),
}));
let mapCenter: unknown;
vi.mock('../components/LocationPickerMap', () => ({
    default: ({
        center,
        onPick,
    }: {
        center: unknown;
        onPick: (lat: number, lng: number) => void;
    }) => {
        mapCenter = center;
        return (
            <button type="button" onClick={() => onPick(-6.1868004, 106.8230009)}>
                Tap the map
            </button>
        );
    },
}));
const smaller = new File(['x'], 'photo.jpg', { type: 'image/jpeg' });
const shrinkPhoto = vi.fn();
vi.mock('../../../utils/photo', () => ({
    shrinkPhoto: (...args: unknown[]) => shrinkPhoto(...args),
}));

import AddStationPage from '../index';

function Admin() {
    return <p>Admin page: {JSON.stringify(useLocation().state)}</p>;
}
const show = () =>
    render(
        <RouterProvider
            router={createMemoryRouter(
                [
                    { path: '/admin/stations/new', Component: AddStationPage },
                    { path: '/admin', Component: Admin },
                ],
                { initialEntries: ['/admin/stations/new'] }
            )}
        />
    );

const PLACE = 'Find a place or coordinates';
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
const number = (name: string, at = 0) => screen.getAllByLabelText(name, { selector: 'input' })[at];
const send = () => press('Create station');
const tapMap = () => press('Tap the map');
const fillIn = async () => {
    type('Station name', 'Thamrin Hub');
    await tapMap();
    type('Price per kWh', '2.500');
};
const sent = () => createStation.mock.lastCall?.[0];

describe('AddStationPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        createStation.mockResolvedValue({ ok: true });
        reverseGeocode.mockResolvedValue({ ok: true, address: 'Jalan M.H. Thamrin, Jakarta' });
        searchPlaces.mockResolvedValue({
            ok: true,
            places: [{ lat: -6.9, lng: 107.6, label: 'Alun-alun, Kota Bandung, Jawa Barat' }],
        });
        shrinkPhoto.mockResolvedValue(smaller);
        URL.createObjectURL = vi.fn(() => 'blob:preview');
        URL.revokeObjectURL = vi.fn();
    });

    it('creates a station and says so on the admin page', async () => {
        show();
        await fillIn();
        type('Amenities', 'Toilet, Kopi, ');
        await send();
        expect(sent()).toEqual({
            name: 'Thamrin Hub',
            address: 'Jalan M.H. Thamrin, Jakarta',
            status: 'AVAILABLE',
            lat: -6.1868,
            lng: 106.823001,
            connectors: [{ type: 'CCS2', powerKW: 50, ports: 2, availablePorts: 2 }],
            pricing: { currency: 'IDR', perKwh: 2500 },
            amenities: ['Toilet', 'Kopi'],
            notes: '',
            lastUpdatedISO: expect.any(String),
        });
        expect(screen.getByText('Admin page: {"saved":"Thamrin Hub"}')).toBeInTheDocument();
    });

    // Only the map could be used, starting from Jakarta wherever the station was.
    it('finds the location by name', async () => {
        show();
        type(PLACE, 'alun-alun bandung');
        fireEvent.click(await screen.findByText('Alun-alun'));
        expect(field(PLACE)).toHaveValue('-6.9000, 107.6000');
        expect(field('Address')).toHaveValue('Alun-alun, Kota Bandung, Jawa Barat');
        expect(reverseGeocode).not.toHaveBeenCalled();
    });

    it('takes coordinates copied from a maps app', async () => {
        show();
        await act(async () => type(PLACE, '-6.9175, 107.6191'));
        expect(reverseGeocode).toHaveBeenCalledWith(-6.9175, 107.6191, expect.anything());
        expect(field('Address')).toHaveValue('Jalan M.H. Thamrin, Jakarta');
    });

    // Moving the pin a few metres replaced a carefully written address.
    it('follows the pin with the address, until somebody writes their own', async () => {
        show();
        await tapMap();
        reverseGeocode.mockResolvedValue({ ok: true, address: 'Jalan Sudirman, Jakarta' });
        await tapMap();
        expect(field('Address')).toHaveValue('Jalan Sudirman, Jakarta');
        type('Address', 'Lantai P2, Plaza Indonesia');
        await tapMap();
        expect(field('Address')).toHaveValue('Lantai P2, Plaza Indonesia');
        expect(reverseGeocode).toHaveBeenCalledTimes(2);
    });

    // The address of the previous spot would be wrong for this one.
    it('does not keep the address of another spot', async () => {
        show();
        await tapMap();
        reverseGeocode.mockResolvedValue({ ok: false, address: null, error: 'No.' });
        await tapMap();
        expect(field('Address')).toHaveValue('');
    });

    it('does not write over an address that is typed during the search for it', async () => {
        let answer: (value: unknown) => void = () => {};
        reverseGeocode.mockReturnValue(new Promise((resolve) => (answer = resolve)));
        show();
        await tapMap();
        expect(screen.getByText('Looking up the address…')).toBeInTheDocument();
        type('Address', 'Lantai P2');
        await act(async () => answer({ ok: true, address: 'Jalan M.H. Thamrin' }));
        expect(field('Address')).toHaveValue('Lantai P2');
        expect(screen.queryByText('Looking up the address…')).not.toBeInTheDocument();
    });

    it('asks for the address when there is none to be found', async () => {
        reverseGeocode.mockResolvedValue({ ok: false, address: null, error: 'No.' });
        show();
        await tapMap();
        expect(
            screen.getByText('No address was found here. Write it yourself.')
        ).toBeInTheDocument();
        expect(field(PLACE)).toHaveValue('-6.1868, 106.8230');
    });

    it('takes the place where the admin is standing', async () => {
        const getCurrentPosition = vi.fn((done) =>
            done({ coords: { latitude: -6.3, longitude: 106.7 } })
        );
        vi.stubGlobal('navigator', { ...navigator, geolocation: { getCurrentPosition } });
        show();
        await press('Use my location');
        expect(field(PLACE)).toHaveValue('-6.3000, 106.7000');
        expect(field('Address')).toHaveValue('Jalan M.H. Thamrin, Jakarta');
        vi.unstubAllGlobals();
    });

    it('says why the location of the admin is not known', async () => {
        const getCurrentPosition = vi.fn((_done, fail) => fail());
        vi.stubGlobal('navigator', { ...navigator, geolocation: { getCurrentPosition } });
        show();
        await tapMap();
        await press('Use my location');
        expect(screen.getByRole('alert')).toHaveTextContent("We couldn't get your location.");
        expect(field(PLACE)).toHaveValue('-6.1868, 106.8230');
        vi.unstubAllGlobals();
    });

    it('goes back to the same place when it is chosen again', async () => {
        const getCurrentPosition = vi.fn((done) =>
            done({ coords: { latitude: -6.3, longitude: 106.7 } })
        );
        vi.stubGlobal('navigator', { ...navigator, geolocation: { getCurrentPosition } });
        show();
        await press('Use my location');
        const before = mapCenter;
        await press('Use my location');
        expect(mapCenter).toEqual(before);
        expect(mapCenter).not.toBe(before);
        vi.unstubAllGlobals();
    });

    it('keeps the spot that was chosen while the location was looked up', async () => {
        let locate: (position: unknown) => void = () => {};
        const getCurrentPosition = vi.fn((done) => (locate = done));
        vi.stubGlobal('navigator', { ...navigator, geolocation: { getCurrentPosition } });
        show();
        await press('Use my location');
        await tapMap();
        await act(async () => locate({ coords: { latitude: -6.3, longitude: 106.7 } }));
        expect(field(PLACE)).toHaveValue('-6.1868, 106.8230');
        vi.unstubAllGlobals();
    });

    // The button at the end seemed to do nothing when only the location was missing.
    it('goes to the location when only that is missing', async () => {
        show();
        type('Station name', 'Thamrin Hub');
        type('Address', 'Jalan Thamrin');
        type('Price per kWh', '2500');
        await send();
        expect(field(PLACE)).toHaveFocus();
    });

    it('says what is missing, at the field itself', async () => {
        show();
        await send();
        expect(screen.getByText('Station name is required.')).toBeInTheDocument();
        expect(field('Station name')).toHaveFocus();
        expect(screen.getByText('Choose where the station is.')).toBeInTheDocument();
        expect(screen.getByText('Address is required.')).toBeInTheDocument();
        expect(screen.getByText('Enter a price above 0.')).toBeInTheDocument();
        expect(createStation).not.toHaveBeenCalled();
    });

    it('shows a price the way it was understood', async () => {
        show();
        type('Price per kWh', '2500');
        expect(field('Price per kWh')).toHaveValue('2,500');
        type('Fast, per kWh', 'free');
        await send();
        expect(field('Fast, per kWh')).toHaveValue('free');
        expect(screen.getByText('Enter a price, or leave it empty.')).toBeInTheDocument();
    });

    it('sends the other prices along when they are there', async () => {
        show();
        await fillIn();
        type('Fast, per kWh', '3.000');
        type('Per minute', '150');
        type('Parking', 'Gratis 1 jam');
        type('Fast, per session', '25.000');
        await send();
        expect(sent().pricing).toEqual({
            currency: 'IDR',
            perKwh: 2500,
            fastPerKwh: 3000,
            perMinute: 150,
            parkingFee: 'Gratis 1 jam',
            fastServiceFee: 25_000,
        });
    });

    // One message below all connectors did not say which number was wrong.
    it('points at the number of a connector that cannot be right', async () => {
        show();
        await fillIn();
        await press('Add connector');
        const second = within(screen.getByLabelText('Connector 2'));
        fireEvent.change(number('Power (kW)', 1), { target: { value: '0' } });
        fireEvent.change(number('Free ports', 1), { target: { value: '3' } });
        await send();
        expect(second.getByText('Enter a number above 0.')).toBeInTheDocument();
        expect(second.getByText('Enter 0 up to the number of ports.')).toBeInTheDocument();
        expect(createStation).not.toHaveBeenCalled();

        fireEvent.click(second.getByLabelText('Remove connector 2'));
        expect(screen.queryByLabelText('Connector 2')).not.toBeInTheDocument();
        expect(screen.queryByLabelText(/Remove connector/)).not.toBeInTheDocument();
        await send();
        expect(sent().connectors).toHaveLength(1);
    });

    // Forgetting the second number made a new station look half full.
    it('counts every port as free, until told otherwise', async () => {
        show();
        fireEvent.change(number('Ports'), { target: { value: '6' } });
        expect(number('Free ports')).toHaveValue(6);
        fireEvent.change(number('Free ports'), { target: { value: '5' } });
        fireEvent.change(number('Ports'), { target: { value: '8' } });
        expect(number('Free ports')).toHaveValue(5);
    });

    // On the way to 12 ports it says 1, just as many as were free. All 12 then became free.
    it('is not fooled by a number that is only half typed', async () => {
        show();
        fireEvent.change(number('Free ports'), { target: { value: '1' } });
        for (const value of ['', '1', '12']) {
            fireEvent.change(number('Ports'), { target: { value } });
        }
        expect(number('Free ports')).toHaveValue(1);
    });

    // Anything above 500 KB was refused, and that is every photo from a phone.
    it('makes a photo small enough by itself', async () => {
        show();
        await fillIn();
        const big = new File([new Uint8Array(900_000)], 'IMG.jpg', { type: 'image/jpeg' });
        await act(async () => {
            fireEvent.change(screen.getByLabelText('Choose photo'), { target: { files: [big] } });
        });
        // One for the page of the station and one for lists.
        expect(shrinkPhoto.mock.calls).toEqual([
            [big, 1600],
            [big, 240],
        ]);
        expect(screen.getByAltText('Photo of the station')).toHaveAttribute(
            'src',
            'blob:preview'
        );
        await send();
        expect(createStation.mock.lastCall?.[1]).toEqual({ picture: smaller, thumb: smaller });
    });

    // Large photos take a moment, and the station was made without its photo.
    it('waits for a photo that is still being made smaller', async () => {
        let ready: (photo: File) => void = () => {};
        shrinkPhoto.mockReturnValue(new Promise((resolve) => (ready = resolve)));
        show();
        fireEvent.change(screen.getByLabelText('Choose photo'), { target: { files: [smaller] } });
        expect(screen.getByText('Preparing photo…')).toBeDisabled();
        expect(screen.getByText('Create station')).toBeDisabled();
        await act(async () => ready(smaller));
        expect(screen.getByText('Create station')).toBeEnabled();
    });

    it('can do without the photo after all', async () => {
        show();
        await fillIn();
        await act(async () => {
            fireEvent.change(screen.getByLabelText('Choose photo'), { target: { files: [smaller] } });
        });
        await press('Remove photo');
        expect(screen.queryByAltText('Photo of the station')).not.toBeInTheDocument();
        await send();
        expect(createStation.mock.lastCall?.[1]).toBeNull();
    });

    it('says so when a file is not a photo', async () => {
        shrinkPhoto.mockRejectedValue(new Error('no'));
        show();
        await act(async () => {
            fireEvent.change(screen.getByLabelText('Choose photo'), { target: { files: [smaller] } });
        });
        expect(screen.getByRole('alert')).toHaveTextContent('This file cannot be opened as a photo');
    });

    it('keeps everything when the server says no', async () => {
        createStation.mockResolvedValue({ ok: false, error: 'Not now.' });
        show();
        await fillIn();
        await send();
        await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Not now.'));
        expect(field('Station name')).toHaveValue('Thamrin Hub');
    });
});
