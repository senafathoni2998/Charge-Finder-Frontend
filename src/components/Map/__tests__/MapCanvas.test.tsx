import { useEffect, useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import i18n from '../../../i18n';
import MapCanvas from '../MapCanvas';

// Mock react-leaflet. The map is zoomed in (18) and given a small bbox so that
// supercluster renders the test stations as individual markers (not clusters).
const WIDE_BOX = { west: -10, south: -10, east: 10, north: 10 };
let box = WIDE_BOX;
let zoom = 18;
const PHONE = { x: 390, y: 787 };
let size = PHONE;
const mockMap = {
  getSize: () => size,
  fitBounds: vi.fn(),
  setView: vi.fn(),
  panInside: vi.fn(),
  on: vi.fn(),
  off: vi.fn(),
  getZoom: () => zoom,
  getCenter: () => ({ lat: 1.5, lng: 1.5 }),
  getBounds: () => ({
    getWest: () => box.west,
    getSouth: () => box.south,
    getEast: () => box.east,
    getNorth: () => box.north,
  }),
};
const mapContainerProps = vi.fn();
const listeners = new Set<any>();
const fireMoveEnd = () => listeners.forEach((handlers) => handlers.moveend?.());

vi.mock('react-leaflet', () => {
  return {
    MapContainer: ({ children, ...props }: any) => {
      mapContainerProps(props);
      return <div data-testid="map-container">{children}</div>;
    },
    Marker: ({ icon, title, eventHandlers }: any) => {
      // Leaflet reads the title once, when it makes the marker.
      const [firstTitle] = useState(title);
      return (
        <button title={firstTitle} onClick={eventHandlers?.click}>
          <span dangerouslySetInnerHTML={{ __html: icon.options.html }} />
        </button>
      );
    },
    TileLayer: () => <div data-testid="tile-layer" />,
    LayerGroup: ({ attribution }: any) => (
      <div data-testid="credit" dangerouslySetInnerHTML={{ __html: attribution }} />
    ),
    CircleMarker: ({ children, eventHandlers, interactive = true }: any) => (
      <div data-testid="circle-marker" data-takes-taps={interactive} onClick={eventHandlers?.click}>
        {children}
      </div>
    ),
    Tooltip: ({ children }: any) => <div data-testid="tooltip">{children}</div>,
    useMap: () => mockMap,
    // Attaches in an effect and again for every new handlers object, like the library.
    useMapEvents: (handlers: any) => {
      useEffect(() => {
        listeners.add(handlers);
        return () => {
          listeners.delete(handlers);
        };
      }, [handlers]);
      return mockMap;
    },
  };
});

describe('MapCanvas', () => {
  beforeEach(() => {
    box = WIDE_BOX;
    zoom = 18;
    size = PHONE;
    vi.clearAllMocks();
  });

  const defaultProps = {
    stations: [],
    bounds: { minLat: 0, maxLat: 10, minLng: 0, maxLng: 10, latSpan: 10, lngSpan: 10 },
    selectedId: null,
    onSelect: vi.fn(),
    userLoc: null,
  };

  it('should render map container and tiles', () => {
    render(<MapCanvas {...defaultProps} />);
    expect(screen.getByTestId('map-container')).toBeInTheDocument();
    expect(screen.getByTestId('tile-layer')).toBeInTheDocument();
  });

  it('should render stations', () => {
    const stations: any = [
      { id: '1', name: 'Station 1', lat: 1, lng: 1, status: 'AVAILABLE' },
      { id: '2', name: 'Station 2', lat: 2, lng: 2, status: 'BUSY', isChargingHere: true },
    ];
    render(<MapCanvas {...defaultProps} stations={stations} />);
    // Check for markers.
    // Logic:
    // Station 1: 1 Marker (status) + 1 Core (interaction) = 2 markers
    // Station 2: 1 Halo (charging) + 1 Marker (status) + 1 Core (interaction) = 3 markers
    // Total markers = 5
    // userLoc is null.
    expect(screen.getAllByTestId('circle-marker')).toHaveLength(5);
  });

  it('should render user location', () => {
    const userLoc = { lat: 5, lng: 5 };
    render(<MapCanvas {...defaultProps} userLoc={userLoc} />);
    // User loc renders two markers (halo + core).
    const dots = screen.getAllByTestId('circle-marker');
    expect(dots).toHaveLength(2);
    // Somebody at a station could not tap that station: their own dot was on top of it.
    for (const dot of dots) expect(dot).toHaveAttribute('data-takes-taps', 'false');
  });

  it('should call onSelect when a station marker is clicked', () => {
    const stations: any = [
        { id: '1', name: 'Station 1', lat: 1, lng: 1, status: 'AVAILABLE' },
    ];
    render(<MapCanvas {...defaultProps} stations={stations} />);
    
    // The core marker has the event handler. In mock, it's just the div.
    // We have 2 markers for this station. The last one is the core interactive one in the loop.
    // Implementation: CircleMarker (color), CircleMarker (core + events).
    // So distinct markers.
    
    // Let's find all markers and click the last one which corresponds to the core with click handler.
    const markers = screen.getAllByTestId('circle-marker');
    const interactiveMarker = markers[markers.length - 1]; 
    
    fireEvent.click(interactiveMarker);
    expect(defaultProps.onSelect).toHaveBeenCalledWith('1');
  });

  // boundsFromStations([]) returns a FINITE fallback box around Jakarta rather
  // than null (utils/distance.ts), so the first render — before stations arrive —
  // satisfied FitBounds' isFinite guard, fitted the map to Jakarta, and latched
  // the one-shot ref. Every later render early-returned, so the map never moved
  // to the user's actual stations. Anyone outside that box got a permanently
  // empty map while the sidebar listed the right stations.
  describe('initial fit', () => {
    const jakartaFallback = {
      minLat: -6.35,
      maxLat: -6.0,
      minLng: 106.6,
      maxLng: 107.05,
      latSpan: 0.35,
      lngSpan: 0.45,
    };

    it('does not consume the one-shot fit while there are no stations', () => {
      mockMap.fitBounds.mockClear();

      render(
        <MapCanvas {...defaultProps} stations={[]} bounds={jakartaFallback} />,
      );

      expect(mockMap.fitBounds).not.toHaveBeenCalled();
    });

    it('fits once stations actually arrive', () => {
      mockMap.fitBounds.mockClear();
      const stations: any = [
        { id: '1', name: 'Bandung', lat: -6.9, lng: 107.6, status: 'AVAILABLE' },
      ];
      const realBounds = {
        minLat: -6.95,
        maxLat: -6.85,
        minLng: 107.55,
        maxLng: 107.65,
        latSpan: 0.1,
        lngSpan: 0.1,
      };

      const { rerender } = render(
        <MapCanvas {...defaultProps} stations={[]} bounds={jakartaFallback} />,
      );
      rerender(
        <MapCanvas {...defaultProps} stations={stations} bounds={realBounds} />,
      );

      expect(mockMap.fitBounds).toHaveBeenCalledTimes(1);
      expect(mockMap.fitBounds).toHaveBeenCalledWith(
        [
          [realBounds.minLat, realBounds.minLng],
          [realBounds.maxLat, realBounds.maxLng],
        ],
        expect.anything(),
      );
    });

    it('still fits only once after the first successful fit', () => {
      mockMap.fitBounds.mockClear();
      const stations: any = [
        { id: '1', name: 'Bandung', lat: -6.9, lng: 107.6, status: 'AVAILABLE' },
      ];

      const { rerender } = render(
        <MapCanvas {...defaultProps} stations={stations} bounds={jakartaFallback} />,
      );
      rerender(
        <MapCanvas
          {...defaultProps}
          stations={stations}
          bounds={{ minLat: 1, maxLat: 2, minLng: 1, maxLng: 2, latSpan: 1, lngSpan: 1 }}
        />,
      );

      // The view is user-controlled after the first fit, so refetches must not
      // yank it back.
      expect(mockMap.fitBounds).toHaveBeenCalledTimes(1);
    });
  });

  const surabaya: any = {
    id: 'sby',
    name: 'Tunjungan',
    lat: -7.26,
    lng: 112.74,
    status: 'AVAILABLE',
  };

  // The visible area was read once when the map was created and then only after a
  // move. Fitting the map to a new city happens before the listener exists, so the
  // markers stayed missing until the person dragged the map a little.
  it('shows markers for stations that arrive after the map has moved elsewhere', () => {
    const { rerender } = render(<MapCanvas {...defaultProps} stations={[]} />);
    expect(screen.queryAllByTestId('circle-marker')).toHaveLength(0);

    box = { west: 112, south: -8, east: 113, north: -7 };
    rerender(<MapCanvas {...defaultProps} stations={[surabaya]} />);

    expect(screen.getAllByTestId('circle-marker').length).toBeGreaterThan(0);
  });

  // A bubble without its number says nothing on a phone, where there is no hover.
  it('writes the number of stations on a cluster', () => {
    zoom = 5;
    const stations: any = [
      { id: '1', name: 'A', lat: 1, lng: 1, status: 'AVAILABLE' },
      { id: '2', name: 'B', lat: 1.001, lng: 1.001, status: 'BUSY' },
      { id: '3', name: 'C', lat: 1.002, lng: 1.002, status: 'OFFLINE' },
    ];
    render(<MapCanvas {...defaultProps} stations={stations} />);

    const cluster = screen.getByTitle('3 stations');
    expect(cluster).toHaveTextContent('3');

    fireEvent.click(cluster);
    expect(mockMap.setView).toHaveBeenCalled();
  });

  it('says it in the language that is chosen now', async () => {
    zoom = 5;
    const stations: any = [
      { id: '1', name: 'A', lat: 1, lng: 1, status: 'AVAILABLE' },
      { id: '2', name: 'B', lat: 1.001, lng: 1.001, status: 'BUSY' },
    ];
    render(<MapCanvas {...defaultProps} stations={stations} />);
    expect(screen.getByTitle('2 stations')).toBeInTheDocument();
    await act(async () => void (await i18n.changeLanguage('id')));
    expect(screen.getByTitle('2 stasiun')).toBeInTheDocument();
  });

  it('names the status in words, not as the internal code', () => {
    render(<MapCanvas {...defaultProps} stations={[{ ...surabaya, lat: 1, lng: 1 }]} />);
    expect(screen.getByTestId('tooltip')).toHaveTextContent('Tunjungan • Available');
  });

  describe('with real stations', () => {
    const real = { ...surabaya, lat: 1, lng: 1, source: { id: 1 }, status: 'UNKNOWN' };
    const show = (patch: object = {}) =>
      render(<MapCanvas {...defaultProps} kind="real" stations={[{ ...real, ...patch }]} />);

    it('explains its colours without a word about free ports', () => {
      show();
      for (const label of ['Station', 'Reported as not working', 'Offline', 'You']) {
        expect(screen.getByText(label)).toBeInTheDocument();
      }
      expect(screen.queryByText('Available')).not.toBeInTheDocument();
      expect(screen.queryByText('Busy')).not.toBeInTheDocument();
    });

    it.each([
      ['', {}],
      [' • Reported as not working', { reportedBroken: true }],
      [' • Offline', { status: 'OFFLINE', reportedBroken: true }],
    ])('names a station with what is known of it: "%s"', (state, patch) => {
      show(patch);
      expect(screen.getByTestId('tooltip').textContent).toBe(`Tunjungan${state}`);
    });

    // Whoever uses the data has to say whose it is, where people see it.
    it('says where they come from, and samples do not', () => {
      const { unmount } = show();
      expect(screen.getByRole('link', { name: 'Open Charge Map' })).toHaveAttribute(
        'href',
        'https://openchargemap.org'
      );
      expect(screen.getByTestId('credit')).toHaveTextContent('CC BY 4.0');
      unmount();
      render(<MapCanvas {...defaultProps} stations={[]} />);
      expect(screen.queryByTestId('credit')).not.toBeInTheDocument();
    });
  });

  describe('moving the map', () => {
    const near: any = { id: '1', name: 'A', lat: 1, lng: 1, status: 'AVAILABLE' };

    it('opens on the restored area instead of fitting to the stations', () => {
      render(
        <MapCanvas
          {...defaultProps}
          stations={[near]}
          selectedId="1"
          initialView={{ lat: -6.6, lng: 106.8, zoom: 13 }}
        />,
      );
      expect(mapContainerProps).toHaveBeenCalledWith(
        expect.objectContaining({ center: [-6.6, 106.8], zoom: 13 }),
      );
      expect(mockMap.fitBounds).not.toHaveBeenCalled();
      expect(mockMap.setView).not.toHaveBeenCalled();
      // The station's card opens straight away, so its marker must not be under it.
      expect(mockMap.panInside).toHaveBeenCalledWith({ lat: 1, lng: 1 }, expect.anything());
    });

    it('leaves the map alone when told not to fit', () => {
      render(<MapCanvas {...defaultProps} stations={[near]} fitToken={null} />);
      expect(mockMap.fitBounds).not.toHaveBeenCalled();
    });

    it('fits again when asked to', () => {
      const { rerender } = render(<MapCanvas {...defaultProps} stations={[near]} fitToken={0} />);
      expect(mockMap.fitBounds).toHaveBeenCalledTimes(1);
      rerender(<MapCanvas {...defaultProps} stations={[near]} fitToken={1} />);
      expect(mockMap.fitBounds).toHaveBeenCalledTimes(2);
    });

    it('goes to the person when they ask for their location', () => {
      zoom = 11;
      const userLoc = { lat: -7.26, lng: 112.75 };
      const { rerender } = render(<MapCanvas {...defaultProps} userLoc={userLoc} focusUserToken={0} />);
      expect(mockMap.setView).not.toHaveBeenCalled();

      rerender(<MapCanvas {...defaultProps} userLoc={userLoc} focusUserToken={1} />);
      expect(mockMap.setView).toHaveBeenCalledWith([-7.26, 112.75], 13, expect.anything());

      // Zero means "stay where you are", not "a new request".
      mockMap.setView.mockClear();
      rerender(<MapCanvas {...defaultProps} userLoc={userLoc} focusUserToken={0} />);
      expect(mockMap.setView).not.toHaveBeenCalled();
    });

    // Tapping a marker used to jump to street level, throwing away the
    // neighbouring stations the person was comparing it with.
    it('keeps the zoom when a marker on screen is tapped', () => {
      zoom = 13;
      const { rerender } = render(<MapCanvas {...defaultProps} stations={[near]} />);
      const markers = screen.getAllByTestId('circle-marker');
      fireEvent.click(markers[markers.length - 1]);
      rerender(<MapCanvas {...defaultProps} stations={[near]} selectedId="1" />);

      expect(mockMap.setView).not.toHaveBeenCalled();
      expect(mockMap.panInside).toHaveBeenCalledWith({ lat: 1, lng: 1 }, expect.anything());
    });

    it('still zooms in on a station chosen from the list', () => {
      zoom = 11;
      const { rerender } = render(<MapCanvas {...defaultProps} stations={[near]} />);
      rerender(<MapCanvas {...defaultProps} stations={[near]} selectedId="1" />);
      expect(mockMap.setView).toHaveBeenCalledWith({ lat: 1, lng: 1 }, 15, expect.anything());
    });
  });

  describe('the space around what is shown', () => {
    const near: any = { id: '1', name: 'A', lat: 1, lng: 1, status: 'AVAILABLE' };
    const room = (call: ReturnType<typeof vi.fn>) => {
      const { paddingTopLeft, paddingBottomRight } = call.mock.lastCall![1];
      return {
        width: size.x - paddingTopLeft[0] - paddingBottomRight[0],
        height: size.y - paddingTopLeft[1] - paddingBottomRight[1],
      };
    };

    // The space for the search bar and the station card was more than the whole height of
    // a phone on its side. The map then opened on a street with no station in sight.
    it.each([
      ['a phone on its side', 667, 263, { compact: true, sideways: true }],
      ['a wide phone on its side', 932, 295, {}],
      ['a small phone with the keyboard open', 360, 220, { compact: true }],
    ])('leaves something of the map on %s', (_name, x, y, layout) => {
      size = { x, y };
      const { rerender } = render(<MapCanvas {...defaultProps} {...layout} stations={[near]} />);
      expect(room(mockMap.fitBounds).height).toBeGreaterThanOrEqual(60);
      expect(room(mockMap.fitBounds).width).toBeGreaterThanOrEqual(60);

      rerender(<MapCanvas {...defaultProps} {...layout} stations={[near]} selectedId="1" />);
      expect(room(mockMap.panInside).height).toBeGreaterThanOrEqual(60);
      expect(room(mockMap.panInside).width).toBeGreaterThanOrEqual(60);
    });

    it('keeps clear of the card, which is on the right of a phone on its side', () => {
      size = { x: 844, y: 333 };
      render(<MapCanvas {...defaultProps} compact sideways stations={[near]} selectedId="1" />);
      expect(mockMap.panInside.mock.lastCall![1].paddingBottomRight[0]).toBeGreaterThan(422);
    });

    it('is as it was where there is enough of it', () => {
      render(<MapCanvas {...defaultProps} compact stations={[near]} />);
      expect(mockMap.fitBounds.mock.lastCall![1]).toMatchObject({
        paddingTopLeft: [36, 128],
        paddingBottomRight: [36, 150],
      });
    });
  });

  it('keeps a station clear of a notice below the search bar', () => {
    size = PHONE;
    const near: any = { id: '1', name: 'A', lat: 1, lng: 1, status: 'AVAILABLE' };
    render(<MapCanvas {...defaultProps} compact topInset={189} stations={[near]} />);
    expect(mockMap.fitBounds.mock.lastCall![1].paddingTopLeft).toEqual([36, 217]);
  });

  // On a phone the coloured filter chips above the map double as the legend.
  it('leaves out the legend and the hint in the compact layout', () => {
    const { rerender } = render(<MapCanvas {...defaultProps} />);
    expect(screen.getByText('Click a marker to preview a station')).toBeInTheDocument();
    expect(screen.getByText('Offline')).toBeInTheDocument();

    rerender(<MapCanvas {...defaultProps} compact />);
    expect(screen.queryByText('Click a marker to preview a station')).not.toBeInTheDocument();
    expect(screen.queryByText('Offline')).not.toBeInTheDocument();
  });

  // The report waits until the map has settled. If a filter was changed meanwhile, the
  // old handler would write the address from before and undo that choice.
  it('reports a move to the newest handler', () => {
    vi.useFakeTimers();
    try {
      const before = vi.fn();
      const after = vi.fn();
      const { rerender } = render(<MapCanvas {...defaultProps} onViewportChange={before} />);
      fireMoveEnd();
      rerender(<MapCanvas {...defaultProps} onViewportChange={after} />);
      vi.advanceTimersByTime(400);

      expect(before).not.toHaveBeenCalled();
      expect(after).toHaveBeenCalledWith(1.5, 1.5, expect.any(Number), 18);
    } finally {
      vi.useRealTimers();
    }
  });

  // Picking a station from the list zooms the map in the same moment React swaps the
  // map's listeners. The move went unnoticed, so coming back from the station opened
  // the map as it was before the zoom.
  it('reports the zoom it makes itself when a station is picked from the list', () => {
    vi.useFakeTimers();
    mockMap.setView.mockImplementation(fireMoveEnd);
    try {
      const onViewportChange = vi.fn();
      const stations: any = [{ id: '1', name: 'A', lat: 1, lng: 1, status: 'AVAILABLE' }];
      const props = { ...defaultProps, stations, onViewportChange, fitToken: null };
      const { rerender } = render(<MapCanvas {...props} />);
      rerender(<MapCanvas {...props} selectedId="1" />);
      vi.advanceTimersByTime(400);

      expect(onViewportChange).toHaveBeenCalledTimes(1);
    } finally {
      mockMap.setView.mockReset();
      vi.useRealTimers();
    }
  });
});
