import { act, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, Link, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { DETOUR, useDetour, useDetourEnd } from '../useDetour';

function StationPage() {
    const detour = useDetour();
    return (
        <>
            <h1>Station</h1>
            <button onClick={() => detour('/car')}>Add a car</button>
            <Link to="/car?next=%2Fstation" state={DETOUR}>
                Car link
            </Link>
        </>
    );
}

function CarPage() {
    const done = useDetourEnd('/profile');
    return <button onClick={done}>Done</button>;
}

const open = (...addresses: string[]) => {
    const router = createMemoryRouter(
        [
            { path: '/station', element: <StationPage /> },
            { path: '/car', element: <CarPage /> },
            { path: '*', element: null },
        ],
        { initialEntries: addresses }
    );
    render(<RouterProvider router={router} />);
    const at = () => router.state.location.pathname + router.state.location.search;
    return { router, at };
};
const press = async (name: string) =>
    act(async () => {
        fireEvent.click(screen.getByText(name));
    });
const goBack = (router: ReturnType<typeof open>['router']) =>
    act(async () => {
        await router.navigate(-1);
    });

describe('a detour', () => {
    // The page was added to the history once more, so its back button led to itself.
    it.each(['Add a car', 'Car link'])('ends where it started, with Back as before (%s)', async (name) => {
        const { router, at } = open('/', '/station?a=1');
        await press(name);
        expect(router.state.location.pathname).toBe('/car');
        await press('Done');
        expect(at()).toBe('/station?a=1');
        await goBack(router);
        expect(at()).toBe('/');
    });

    it('says where it started, for when the page is loaded again', async () => {
        const { at } = open('/station?a=1#reviews');
        await press('Add a car');
        expect(at()).toBe('/car?next=%2Fstation%3Fa%3D1%23reviews');
    });

    it('takes the place of the page for somebody who was sent here on the way', async () => {
        const { router, at } = open('/', '/car?next=%2Fstation');
        await press('Done');
        expect(at()).toBe('/station');
        await goBack(router);
        expect(at()).toBe('/');
    });

    it('ends somewhere sensible for somebody who came by themselves', async () => {
        const { at } = open('/car');
        await press('Done');
        expect(at()).toBe('/profile');
    });

    it('never leads out of the app', async () => {
        const { at } = open('/car?next=%2F%2Fevil.example');
        await press('Done');
        expect(at()).toBe('/');
    });
});
