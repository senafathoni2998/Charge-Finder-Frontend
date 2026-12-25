import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const navigate = vi.fn();
const useRouteError = vi.fn();
vi.mock('react-router', async () => ({
    ...(await vi.importActual<typeof import('react-router')>('react-router')),
    useNavigate: () => navigate,
    useRouteError: () => useRouteError(),
}));

import RouteErrorPage from '../index';

const show = (error: unknown) => {
    useRouteError.mockReturnValue(error);
    render(
        <MemoryRouter>
            <RouteErrorPage />
        </MemoryRouter>
    );
};

describe('RouteErrorPage', () => {
    beforeEach(() => vi.clearAllMocks());

    // "Failed to fetch dynamically imported module" was all it said: without a
    // connection, or in a tab that was open while a new version went live.
    it('says what to do, and keeps the technical part small', () => {
        show(new Error('Failed to fetch dynamically imported module'));
        expect(
            screen.getByRole('heading', { level: 1, name: "This page didn't load" })
        ).toBeInTheDocument();
        expect(screen.getByText('Check your connection, then try again.')).toBeInTheDocument();
        expect(
            screen.getByText('Details: Failed to fetch dynamically imported module')
        ).toBeInTheDocument();
    });

    it('loads the page again', () => {
        show(new Error('boom'));
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(navigate).toHaveBeenCalledWith(0);
    });

    // React Router keeps what went wrong with a page until the app is loaded again. The
    // station stayed broken for somebody who went on to the map and then back to it.
    it('leads to the map as well, and loads the app again on the way', () => {
        show(null);
        const link = screen.getByRole('link', { name: 'Back to map' });
        expect(link).toHaveAttribute('href', '/');
        // Left to the browser, where the router would have stopped it.
        expect(fireEvent.click(link)).toBe(true);
        expect(screen.queryByText(/^Details/)).not.toBeInTheDocument();
    });

    it('names the status of an answer that went wrong', () => {
        show({ status: 405, statusText: 'Method Not Allowed', internal: true, data: '' });
        expect(screen.getByText('Details: 405 Method Not Allowed')).toBeInTheDocument();
    });
});
