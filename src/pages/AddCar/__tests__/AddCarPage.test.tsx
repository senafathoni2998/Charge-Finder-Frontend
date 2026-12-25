import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import AddCarPage from '../index';
import * as reduxHooks from '../../../app/hooks';
import { createCarRequest } from '../addCarRoute';

vi.mock('../../../app/hooks', () => ({ useAppSelector: vi.fn() }));
vi.mock('../addCarRoute', () => ({ createCarRequest: vi.fn() }));

const NEW_CAR = '/profile/cars/new';
const open = (address = NEW_CAR) => {
    const router = createMemoryRouter(
        [
            { path: NEW_CAR, element: <AddCarPage /> },
            { path: '*', element: <p>Another page</p> },
        ],
        { initialEntries: [address] }
    );
    render(<RouterProvider router={router} />);
    return () => router.state.location.pathname;
};
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('AddCarPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(createCarRequest).mockResolvedValue({ ok: true });
        (reduxHooks.useAppSelector as any).mockImplementation((selector: any) =>
            selector({ auth: { email: 'test@test.com', userId: 'user123' } })
        );
    });

    it('renders the page title', () => {
        open();
        expect(screen.getByText('Add a car')).toBeInTheDocument();
    });

    it('blocks submit + shows an error when no connector is selected', async () => {
        open();
        press('Save car');

        await waitFor(() =>
            expect(
                screen.getByText('Select at least one connector type.')
            ).toBeInTheDocument()
        );
        expect(createCarRequest).not.toHaveBeenCalled();
    });

    it('creates the car + goes to the profile on a valid submit', async () => {
        const at = open();
        fireEvent.click(screen.getByText('Type2'));
        press('Save car');

        await waitFor(() => expect(at()).toBe('/profile'));
        expect(createCarRequest).toHaveBeenCalledWith(
            expect.objectContaining({
                userId: 'user123',
                email: 'test@test.com',
                connectorTypes: ['Type2'],
            })
        );
    });

    // Someone sent here from a station lost that station and had to look it up again.
    it('returns to the page that asked for a car', async () => {
        const at = open(`${NEW_CAR}?next=%2Fstation%2Fs1`);
        fireEvent.click(screen.getByText('Type2'));
        press('Save car');
        await waitFor(() => expect(at()).toBe('/station/s1'));
    });

    it('returns there on cancel too', async () => {
        const at = open(`${NEW_CAR}?next=%2Fstation%2Fs1`);
        press('Cancel');
        await waitFor(() => expect(at()).toBe('/station/s1'));
        expect(createCarRequest).not.toHaveBeenCalled();
    });

    it('shows the server error on failure', async () => {
        vi.mocked(createCarRequest).mockResolvedValue({ ok: false, error: 'Server error' });
        const at = open();
        fireEvent.click(screen.getByText('CCS2'));
        press('Save car');

        await waitFor(() =>
            expect(screen.getByText('Server error')).toBeInTheDocument()
        );
        expect(at()).toBe(NEW_CAR);
    });

    it('goes to the profile on cancel', async () => {
        const at = open();
        press('Cancel');
        await waitFor(() => expect(at()).toBe('/profile'));
    });
});
