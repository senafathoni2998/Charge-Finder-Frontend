import { act, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { useMainPageSearchState } from '../useSearchState';

type Update = ReturnType<typeof useMainPageSearchState>[1];
const VIEW = { lat: -6.2, lng: 106.8, zoom: 13 };

function MapPage({ onPress }: { onPress: (updateSearch: Update) => void }) {
    const [, updateSearch] = useMainPageSearchState();
    return <button onClick={() => onPress(updateSearch)}>Change</button>;
}

const open = (onPress: (updateSearch: Update) => void, path = '/') => {
    let arrive = () => {};
    const arriving = new Promise<{ Component: () => null }>((resolve) => {
        arrive = () => resolve({ Component: () => null });
    });
    const router = createMemoryRouter(
        [
            { path: '/', element: <MapPage onPress={onPress} /> },
            { path: '/station', lazy: () => arriving },
        ],
        { initialEntries: [path] }
    );
    render(<RouterProvider router={router} />);
    return {
        router,
        arrive: () => act(async () => arrive()),
        url: () => decodeURIComponent(router.state.location.pathname + router.state.location.search),
    };
};
const press = () => fireEvent.click(screen.getByRole('button', { name: 'Change' }));

describe('useMainPageSearchState', () => {
    // The map reports where it is a moment after it moved. When that landed right
    // after a station was picked, it started from the address before the pick and the
    // station was deselected again.
    it('builds each change on the one before it, even within the same moment', () => {
        const { url } = open((updateSearch) => {
            updateSearch({ selectedId: 'a' });
            updateSearch({ view: VIEW });
        });
        press();
        expect(url()).toContain('station=a');
        expect(url()).toContain('map=13/-6.2000/106.8000');
    });

    it('starts from the address again after navigating', async () => {
        const { router, url } = open((updateSearch) => updateSearch({ selectedId: 'a' }), '/?q=plaza');
        await act(async () => {
            await router.navigate('/?status=BUSY');
        });
        press();
        expect(url()).toBe('/?status=BUSY&station=a');
    });

    // Somebody opened a station right after picking it. The map was still reporting its
    // move, and changing the address called off the page that was on its way.
    it('leaves the address alone while another page is on its way', async () => {
        const { router, arrive, url } = open((updateSearch) => updateSearch({ view: VIEW }));
        act(() => void router.navigate('/station'));
        press();
        await arrive();
        expect(url()).toBe('/station');
    });

    // Finding out where somebody is can take ten seconds.
    it('does not pull anybody back who has left', async () => {
        let updateLater: Update = () => {};
        const { router, arrive, url } = open((updateSearch) => {
            updateLater = updateSearch;
        });
        press();
        act(() => void router.navigate('/station'));
        await arrive();
        act(() => updateLater({ view: VIEW }));
        expect(url()).toBe('/station');
    });
});
