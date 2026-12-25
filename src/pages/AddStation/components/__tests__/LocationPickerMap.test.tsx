import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useMap, useMapEvents } from 'react-leaflet';
import LocationPickerMap from '../LocationPickerMap';

vi.mock('react-leaflet', () => ({
    MapContainer: ({ children }: any) => <div>{children}</div>,
    TileLayer: () => <div>TileLayer</div>,
    CircleMarker: ({ center }: any) => <div>Pin at {center.lat}</div>,
    useMap: vi.fn(),
    useMapEvents: vi.fn(),
}));

const setView = vi.fn();
const getZoom = vi.fn();
const onPick = vi.fn();
const show = (center: any, selected: any = null) => (
    <LocationPickerMap center={center} selected={selected} onPick={onPick} />
);

describe('LocationPickerMap', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        getZoom.mockReturnValue(11);
        vi.mocked(useMap).mockReturnValue({ setView, getZoom } as never);
    });

    it('starts without a pin', () => {
        render(show(null));
        expect(screen.getByText('TileLayer')).toBeInTheDocument();
        expect(screen.queryByText(/Pin at/)).not.toBeInTheDocument();
        expect(setView).not.toHaveBeenCalled();
    });

    // From the whole of Jakarta it is impossible to tell whether a pin is right.
    it('goes to a place that was found, close enough to see the street', () => {
        const { rerender } = render(show({ lat: 10, lng: 20 }, { lat: 10, lng: 20 }));
        expect(screen.getByText('Pin at 10')).toBeInTheDocument();
        expect(setView).toHaveBeenLastCalledWith({ lat: 10, lng: 20 }, 16, { animate: false });
        getZoom.mockReturnValue(18);
        rerender(show({ lat: 30, lng: 40 }, { lat: 30, lng: 40 }));
        expect(setView).toHaveBeenLastCalledWith({ lat: 30, lng: 40 }, 18, { animate: false });
    });

    // Dragged away, there was no going back to the place that was just searched for.
    it('goes there again when the same place is chosen again', () => {
        const { rerender } = render(show({ lat: 10, lng: 20 }));
        rerender(show({ lat: 10, lng: 20 }));
        expect(setView).toHaveBeenCalledTimes(2);
    });

    it('stays put when somebody taps on it', () => {
        const center = { lat: 10, lng: 20 };
        const { rerender } = render(show(center, { lat: 10, lng: 20 }));
        const { click } = vi.mocked(useMapEvents).mock.lastCall?.[0] as any;
        click({ latlng: { lat: 10.001, lng: 20.001 } });
        expect(onPick).toHaveBeenCalledWith(10.001, 20.001);
        rerender(show(center, { lat: 10.001, lng: 20.001 }));
        expect(screen.getByText('Pin at 10.001')).toBeInTheDocument();
        expect(setView).toHaveBeenCalledTimes(1);
    });
});
