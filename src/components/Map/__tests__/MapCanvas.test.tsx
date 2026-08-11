import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import MapCanvas from '../MapCanvas';

// Mock react-leaflet. The map is zoomed in (18) and given a small bbox so that
// supercluster renders the test stations as individual markers (not clusters).
const mockMap = {
  fitBounds: vi.fn(),
  setView: vi.fn(),
  getZoom: () => 18,
  getCenter: () => ({ lat: 1.5, lng: 1.5 }),
  getBounds: () => ({
    getWest: () => -10,
    getSouth: () => -10,
    getEast: () => 10,
    getNorth: () => 10,
  }),
};

vi.mock('react-leaflet', () => {
  return {
    MapContainer: ({ children }: any) => <div data-testid="map-container">{children}</div>,
    TileLayer: () => <div data-testid="tile-layer" />,
    CircleMarker: ({ children, eventHandlers }: any) => (
      <div data-testid="circle-marker" onClick={eventHandlers?.click}>
        {children}
      </div>
    ),
    Tooltip: ({ children }: any) => <div data-testid="tooltip">{children}</div>,
    useMap: () => mockMap,
    useMapEvents: () => mockMap,
  };
});

describe('MapCanvas', () => {
  const defaultProps = {
    stations: [],
    bounds: { minLat: 0, maxLat: 10, minLng: 0, maxLng: 10 },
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
    expect(screen.getAllByTestId('circle-marker')).toHaveLength(2);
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
          bounds={{ minLat: 1, maxLat: 2, minLng: 1, maxLng: 2 }}
        />,
      );

      // The view is user-controlled after the first fit, so refetches must not
      // yank it back.
      expect(mockMap.fitBounds).toHaveBeenCalledTimes(1);
    });
  });
});
