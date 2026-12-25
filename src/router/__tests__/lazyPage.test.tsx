import { act, render, screen } from '@testing-library/react';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lazyPage } from '../lazyPage';

const visit = async (...page: Parameters<typeof lazyPage>) => {
    const router = createMemoryRouter(
        [
            {
                path: '/',
                element: (
                    <>
                        <p>App bar</p>
                        <Outlet />
                    </>
                ),
                children: [
                    { index: true, element: <p>The map</p> },
                    { path: 'trip', lazy: lazyPage(...page), errorElement: <p>Did not load</p> },
                ],
            },
        ],
        { initialEntries: ['/'] }
    );
    render(<RouterProvider router={router} />);
    await act(() => router.navigate('/trip'));
};

describe('lazyPage', () => {
    beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
    afterEach(() => vi.restoreAllMocks());

    it('shows the page once its code is there', async () => {
        await visit(() => Promise.resolve({ default: () => <p>Trip planner</p> }));
        expect(screen.getByText('Trip planner')).toBeInTheDocument();
    });

    it('passes on what else the page has', async () => {
        const loader = vi.fn(() => null);
        await visit(
            () => Promise.resolve({ default: () => <p>Trip planner</p> }),
            () => ({ loader })
        );
        expect(loader).toHaveBeenCalled();
    });

    // The whole app went blank, bar and all, as soon as the connection was gone.
    it('says so when the code cannot be fetched', async () => {
        await visit(() => Promise.reject(new Error('Failed to fetch')));
        expect(screen.getByText('Did not load')).toBeInTheDocument();
        expect(screen.getByText('App bar')).toBeInTheDocument();
    });
});
