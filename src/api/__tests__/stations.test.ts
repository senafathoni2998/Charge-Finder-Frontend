import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchStations, fetchStationById, fetchStationAvailability } from '../stations';

describe('stations API', () => {
  const baseUrl = 'http://localhost:3000';

  beforeEach(() => {
    vi.stubEnv('VITE_APP_BACKEND_URL', baseUrl);
    global.fetch = vi.fn();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  describe('fetchStations', () => {
    it('should fetch stations successfully without params', async () => {
      const mockStations = [{ id: '1', name: 'Station 1' }];
      (global.fetch as any).mockResolvedValue({
        ok: true,
        json: async () => ({ stations: mockStations }),
      });

      const result = await fetchStations();
      expect(result).toEqual({ ok: true, stations: mockStations });
      expect(fetch).toHaveBeenCalledWith(`${baseUrl}/stations`, expect.objectContaining({ method: 'GET' }));
    });

    // The service worker answers with a list from before when the server cannot be reached.
    it('passes on how old the list is', async () => {
      (global.fetch as any).mockResolvedValue({
        ok: true,
        json: async () => ({ stations: [], savedAt: 1_700_000_000_000 }),
      });
      expect(await fetchStations()).toMatchObject({ ok: true, savedAt: 1_700_000_000_000 });
    });

    // Right after a change, the browser's copy still has the old name.
    it('skips the copy the browser keeps when it has to be up to date', async () => {
      (global.fetch as any).mockResolvedValue({
        ok: true,
        json: async () => ({ stations: [] }),
      });
      await fetchStations({ fresh: true });
      expect(fetch).toHaveBeenLastCalledWith(
        `${baseUrl}/stations`,
        expect.objectContaining({ cache: 'no-store' })
      );
      await fetchStations();
      expect((fetch as any).mock.lastCall[1]).not.toHaveProperty('cache');
    });

    it('should fetch stations with params', async () => {
      const params = { lat: 10, lng: 20, radiusKm: 5 };
      const mockStations = [{ id: '1', name: 'Station 1' }];
      (global.fetch as any).mockResolvedValue({
        ok: true,
        json: async () => ({ stations: mockStations }),
      });

      const result = await fetchStations(params);
      expect(result).toEqual({ ok: true, stations: mockStations });
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining(`lat=10&lng=20&radiusKm=5`),
        expect.objectContaining({ method: 'GET' })
      );
    });

    // A server from before there were real stations takes no notice of the kind, and sends
    // samples. The map would show those as places to go to.
    it.each([
      ['real', ['1']],
      ['sample', ['2']],
    ] as const)('only takes %s ones when it asks for those', async (kind, ids) => {
      const stations = [{ id: '1', source: { id: 7 } }, { id: '2' }];
      (global.fetch as any).mockResolvedValue({ ok: true, json: async () => ({ stations }) });
      const result = await fetchStations({ lat: 10, lng: 20, kind });
      expect(result.stations.map(({ id }) => id)).toEqual(ids);
    });

    it('asks for the kind of station that is wanted', async () => {
      (global.fetch as any).mockResolvedValue({ ok: true, json: async () => ({ stations: [] }) });
      const asked = async (params: Parameters<typeof fetchStations>[0]) => {
        await fetchStations(params);
        return new URL((fetch as any).mock.lastCall[0]).searchParams.get('kind');
      };
      expect(await asked({ lat: 10, lng: 20, kind: 'real' })).toBe('real');
      expect(await asked({ lat: 10, lng: 20, kind: 'sample' })).toBe('sample');
      expect(await asked({ lat: 10, lng: 20 })).toBeNull();
    });

    // The list has hundreds of them, so the server leaves out what they do not have.
    it('fills in what the list of real stations leaves out', async () => {
      const real = { id: '1', name: 'SPKLU', source: { id: 7 }, pricing: { currency: 'IDR' } };
      const sample = { id: '2', name: 'Sample' };
      (global.fetch as any).mockResolvedValue({
        ok: true,
        json: async () => ({ stations: [real, sample] }),
      });
      expect((await fetchStations()).stations).toEqual([
        { ...real, photos: [], amenities: [], lastUpdatedISO: '' },
        sample,
      ]);
    });

    it('can ask for the nearest ones with a plug that fits', async () => {
      (global.fetch as any).mockResolvedValue({ ok: true, json: async () => ({ stations: [] }) });
      const asked = async (connectorTypes: string) => {
        await fetchStations({ lat: 10, lng: 20, connectorTypes });
        return new URL((fetch as any).mock.lastCall[0]).searchParams;
      };
      expect((await asked('CCS2,Type2')).get('connectorTypes')).toBe('CCS2,Type2');
      expect((await asked('')).has('connectorTypes')).toBe(false);
    });
  });

  describe('fetchStationById', () => {
    // Browsers may show an old version for five minutes. Whoever edits a station then
    // would put back what somebody else has just changed.
    it('can ask for the latest version', async () => {
      (global.fetch as any).mockResolvedValue({ ok: true, json: async () => ({ station: { id: '1' } }) });
      await fetchStationById('1', { fresh: true });
      expect((fetch as any).mock.lastCall[1]).toMatchObject({ cache: 'no-store' });
      await fetchStationById('1');
      expect((fetch as any).mock.lastCall[1]).not.toHaveProperty('cache');
    });

    const stationId = '123';

    it('should return error if stationId is missing', async () => {
      const result = await fetchStationById('');
      expect(result).toEqual({ ok: false, station: null, error: "Station ID is missing." });
    });

    it('should fetch station successfully', async () => {
      const mockStation = { id: stationId, name: 'Station 1' };
      (global.fetch as any).mockResolvedValue({
        ok: true,
        json: async () => ({ station: mockStation }),
      });

      const result = await fetchStationById(stationId);
      expect(result).toEqual({ ok: true, station: mockStation });
      expect(fetch).toHaveBeenCalledWith(`${baseUrl}/stations/${stationId}`, expect.objectContaining({ method: 'GET' }));
    });

    it('should handle station not found (null)', async () => {
        (global.fetch as any).mockResolvedValue({
          ok: true,
          json: async () => null,
        });
  
        const result = await fetchStationById(stationId);
        expect(result).toEqual({ ok: false, station: null, error: "Station not found." });
      });

    it('tells a missing station from a failure worth retrying', async () => {
      const reply = (status: number) =>
        (global.fetch as any).mockResolvedValue({
          ok: false,
          status,
          json: async () => ({ message: 'x' }),
        });
      reply(404);
      expect((await fetchStationById(stationId)).notFound).toBe(true);
      reply(422);
      expect((await fetchStationById(stationId)).notFound).toBe(true);
      reply(500);
      expect((await fetchStationById(stationId)).notFound).toBeUndefined();
    });
  });

  describe('fetchStationAvailability', () => {
    const stationId = 'st1';
    const availability = {
      stationId,
      status: 'AVAILABLE',
      lastUpdatedISO: '2026-01-01T00:00:00.000Z',
      connectors: [{ type: 'CCS2', powerKW: 100, ports: 4, availablePorts: 2 }],
    };

    it('fetches live availability from the availability endpoint', async () => {
      (global.fetch as any).mockResolvedValue({
        ok: true,
        json: async () => ({ availability }),
      });

      const result = await fetchStationAvailability(stationId);
      expect(result).toEqual({ ok: true, availability });
      expect(fetch).toHaveBeenCalledWith(
        `${baseUrl}/stations/${stationId}/availability`,
        expect.objectContaining({ method: 'GET' })
      );
    });

    it('returns an error without fetching when stationId is missing', async () => {
      const result = await fetchStationAvailability('');
      expect(result.ok).toBe(false);
      expect(result.availability).toBeNull();
      expect(fetch).not.toHaveBeenCalled();
    });

    it('surfaces the API error on failure', async () => {
      (global.fetch as any).mockResolvedValue({
        ok: false,
        status: 500,
        json: async () => ({ message: 'boom' }),
      });
      const result = await fetchStationAvailability(stationId);
      expect(result).toEqual({ ok: false, availability: null, error: 'boom' });
    });
  });
});
