import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  addStationPicture,
  changeStationPicture,
  createStation,
  deleteStation,
  removeStationPicture,
  setStationClosed,
  updateStation,
} from '../adminStations';

describe('adminStations API', () => {
  const baseUrl = 'http://localhost:3000';

  // A fully-shaped station payload (what buildStationPayload produces at runtime),
  // used by the cases with a photo.
  const fullPayload: any = {
    name: 'Hero Station',
    address: '1 Main St',
    status: 'AVAILABLE',
    lat: -6.2,
    lng: 106.8,
    connectors: [{ type: 'CCS2', powerKW: 50, ports: 2, availablePorts: 1 }],
    pricing: { currency: 'IDR', perKwh: 2700 },
    amenities: ['Wi-Fi'],
    notes: null,
    lastUpdatedISO: '2026-01-01T00:00:00.000Z',
  };

  beforeEach(() => {
    vi.stubEnv('VITE_APP_BACKEND_URL', baseUrl);
    global.fetch = vi.fn();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  describe('createStation', () => {
    const validPayload: any = {
      name: 'Test Station',
      latitude: 10,
      longitude: 20,
      connectors: [],
    };

    it('should return error if backend URL is not configured', async () => {
      vi.stubEnv('VITE_APP_BACKEND_URL', '');
      const result = await createStation(validPayload);
      expect(result).toEqual({
        ok: false,
        station: null,
        error: "Backend URL is not configured.",
      });
    });

    it('should create a station successfully', async () => {
      const mockStation = { id: '123', ...validPayload };
      (global.fetch as any).mockResolvedValue({
        ok: true,
        json: async () => ({ station: mockStation }),
      });

      const result = await createStation(validPayload);
      expect(result).toEqual({ ok: true, station: mockStation });
      expect(fetch).toHaveBeenCalledWith(`${baseUrl}/stations/add-station`, expect.objectContaining({
        method: 'POST',
        body: JSON.stringify(validPayload),
      }));
    });

    it('should handle API errors', async () => {
      (global.fetch as any).mockResolvedValue({
        ok: false,
        json: async () => ({ message: 'Validation failed' }),
      });

      const result = await createStation(validPayload);
      expect(result).toEqual({
        ok: false,
        station: null,
        error: 'Validation failed',
      });
    });

    it('should handle network errors', async () => {
      (global.fetch as any).mockRejectedValue(new Error('Network error'));

      const result = await createStation(validPayload);
      expect(result).toEqual({
        ok: false,
        station: null,
        error: 'Network error',
      });
    });

    const jpeg = (name: string) => new File([name], `${name}.jpg`, { type: 'image/jpeg' });
    const photo = { picture: jpeg('large'), thumb: jpeg('small') };

    it('sends a photo along in both sizes', async () => {
      (global.fetch as any).mockResolvedValue({
        ok: true,
        json: async () => ({ station: { id: '1' } }),
      });
      expect((await createStation(fullPayload, photo)).ok).toBe(true);
      const [url, init] = (global.fetch as any).mock.calls[0];
      expect(url).toBe(`${baseUrl}/stations/add-station`);
      expect(init.method).toBe('POST');
      const form = init.body as FormData;
      expect(form.get('picture')).toBe(photo.picture);
      expect(form.get('thumb')).toBe(photo.thumb);
      expect(form.get('name')).toBe('Hero Station');
      expect(JSON.parse(form.get('connectors') as string)).toEqual(fullPayload.connectors);
      expect(JSON.parse(form.get('pricing') as string)).toEqual(fullPayload.pricing);
    });

    it.each([
      ['no picture', new File(['x'], 'a.txt', { type: 'text/plain' }), 'The photo must be a PNG or JPG image.'],
      ['webp', new File(['x'], 'a.webp', { type: 'image/webp' }), 'The photo must be a PNG or JPG image.'],
      ['too large', new File([new Uint8Array(500_001)], 'a.png', { type: 'image/png' }), 'The photo must be smaller than 500 KB.'],
    ])('does not even send a file that the server would refuse: %s', async (_, file, error) => {
      const refused = { ok: false, station: null, error };
      expect(await createStation(fullPayload, { ...photo, picture: file })).toEqual(refused);
      expect(await createStation(fullPayload, { ...photo, thumb: file })).toEqual(refused);
      expect(await addStationPicture('s1', { ...photo, picture: file })).toEqual({ ok: false, error });
      expect(fetch).not.toHaveBeenCalled();
    });
  });

  describe('the photos of a station', () => {
    const jpeg = (name: string) => new File([name], `${name}.jpg`, { type: 'image/jpeg' });
    const photo = { picture: jpeg('large'), thumb: jpeg('small') };
    const pictures = [{ id: 'p1', path: 'uploads/a.jpeg', thumb: 'uploads/b.jpeg' }];
    const lastCall = () => {
      const [url, init] = (global.fetch as any).mock.lastCall;
      return { url: url.replace(baseUrl, ''), method: init.method, body: init.body };
    };

    beforeEach(() => {
      (global.fetch as any).mockResolvedValue({ ok: true, json: async () => ({ pictures }) });
    });

    it('can be added, with a caption', async () => {
      expect(await addStationPicture('s 1', photo, '  Gate 2 ')).toEqual({ ok: true, pictures });
      const { url, method, body } = lastCall();
      expect([method, url]).toEqual(['POST', '/stations/s%201/pictures']);
      expect(body.get('picture')).toBe(photo.picture);
      expect(body.get('thumb')).toBe(photo.thumb);
      expect(body.get('label')).toBe('Gate 2');
      await addStationPicture('s1', photo, '  ');
      expect(lastCall().body.has('label')).toBe(false);
    });

    it('can be changed and removed', async () => {
      expect(await changeStationPicture('s1', 'p1', { first: true })).toEqual({ ok: true, pictures });
      expect(lastCall()).toEqual({
        method: 'PATCH',
        url: '/stations/s1/pictures/p1',
        body: JSON.stringify({ first: true }),
      });
      expect(await removeStationPicture('s1', 'p1')).toEqual({ ok: true, pictures });
      expect(lastCall()).toMatchObject({ method: 'DELETE', url: '/stations/s1/pictures/p1' });
    });

    it('say why something did not work', async () => {
      (global.fetch as any).mockResolvedValue({
        ok: false,
        status: 409,
        json: async () => ({ message: 'This station has five photos already. Take one away first.' }),
      });
      expect(await addStationPicture('s1', photo)).toEqual({
        ok: false,
        error: 'This station has five photos already. Take one away first.',
      });
    });
  });

  describe('updateStation', () => {
    const stationId = '123';
    const updatePayload = { name: 'Updated Station' };

    it('should return error if backend URL is not configured', async () => {
      vi.stubEnv('VITE_APP_BACKEND_URL', '');
      const result = await updateStation(stationId, updatePayload as any);
      expect(result).toEqual({
        ok: false,
        station: null,
        error: "Backend URL is not configured.",
      });
    });

    it('should return error if stationId is missing', async () => {
      const result = await updateStation('', updatePayload as any);
      expect(result).toEqual({
        ok: false,
        station: null,
        error: "Station ID is missing.",
      });
    });

    it('should update a station successfully', async () => {
      const mockStation = { id: stationId, ...updatePayload };
      (global.fetch as any).mockResolvedValue({
        ok: true,
        json: async () => ({ station: mockStation }),
      });

      const result = await updateStation(stationId, updatePayload as any);
      expect(result).toEqual({ ok: true, station: mockStation });
      expect(fetch).toHaveBeenCalledWith(`${baseUrl}/stations/update-station`, expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ ...updatePayload, stationId }),
      }));
    });

    it('should handle API errors', async () => {
      (global.fetch as any).mockResolvedValue({
        ok: false,
        json: async () => ({ message: 'Update failed' }),
      });

      const result = await updateStation(stationId, updatePayload as any);
      expect(result).toEqual({
        ok: false,
        station: null,
        error: 'Update failed',
      });
    });
  });

  describe('setStationClosed', () => {
    it('closes a station, and answers with how it is now', async () => {
      const station = { id: '123', status: 'OFFLINE', closedByAdmin: true };
      (global.fetch as any).mockResolvedValue({ ok: true, json: async () => ({ station }) });

      expect(await setStationClosed('123', true)).toEqual({ ok: true, station });
      const [url, init] = (global.fetch as any).mock.lastCall;
      expect(url).toBe(`${baseUrl}/stations/123/closed`);
      expect(init.method).toBe('PATCH');
      expect(JSON.parse(init.body)).toEqual({ closed: true });
    });

    it('says why it did not work', async () => {
      (global.fetch as any).mockResolvedValue({
        ok: false,
        status: 404,
        json: async () => ({ message: 'Station not found.' }),
      });
      expect(await setStationClosed('123', false)).toEqual({
        ok: false,
        station: null,
        error: 'Station not found.',
      });
    });
  });

  describe('deleteStation', () => {
    const stationId = '123';

    it('should return error if backend URL is not configured', async () => {
      vi.stubEnv('VITE_APP_BACKEND_URL', '');
      const result = await deleteStation(stationId);
      expect(result).toEqual({
        ok: false,
        error: "Backend URL is not configured.",
      });
    });

    it('should return error if stationId is missing', async () => {
      const result = await deleteStation('');
      expect(result).toEqual({
        ok: false,
        error: "Station ID is missing.",
      });
    });

    it('should delete a station successfully', async () => {
      (global.fetch as any).mockResolvedValue({
        ok: true,
        json: async () => ({}),
      });

      const result = await deleteStation(stationId);
      expect(result).toEqual({ ok: true });
      expect(fetch).toHaveBeenCalledWith(`${baseUrl}/stations/delete-station`, expect.objectContaining({
        method: 'DELETE',
        body: JSON.stringify({ stationId }),
      }));
    });

    it('should handle API errors', async () => {
      (global.fetch as any).mockResolvedValue({
        ok: false,
        json: async () => ({ message: 'Deletion failed' }),
      });

      const result = await deleteStation(stationId);
      expect(result).toEqual({
        ok: false,
        error: 'Deletion failed',
      });
    });
  });
});
