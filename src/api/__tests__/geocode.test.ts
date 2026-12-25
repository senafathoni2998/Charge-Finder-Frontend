import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import i18n from '../../i18n';
import { reverseGeocode, searchPlaces } from '../geocode';

describe('geocode API', () => {
  beforeEach(() => {
    global.fetch = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('reverseGeocode', () => {
    const lat = 10;
    const lng = 20;

    it('should return error for invalid coordinates', async () => {
      const result = await reverseGeocode(NaN, lng);
      expect(result).toEqual({ ok: false, address: null, error: "Invalid coordinates." });
    });

    it('should resolve address successfully', async () => {
      const mockAddress = '123 Main St';
      (global.fetch as any).mockResolvedValue({
        ok: true,
        json: async () => ({ display_name: mockAddress }),
      });

      const result = await reverseGeocode(lat, lng);
      expect(result).toEqual({ ok: true, address: mockAddress });
      expect(fetch).toHaveBeenCalledWith(expect.stringContaining('nominatim.openstreetmap.org'), expect.objectContaining({ method: 'GET' }));
    });

    it('should handle no address found', async () => {
        (global.fetch as any).mockResolvedValue({
            ok: true,
            json: async () => ({ }),
        });
    
        const result = await reverseGeocode(lat, lng);
        expect(result).toEqual({ ok: false, address: null, error: "No address found." });
    });

    it('should handle API errors', async () => {
      (global.fetch as any).mockResolvedValue({
        ok: false,
        json: async () => ({ message: 'Service unavailable' }),
      });

      const result = await reverseGeocode(lat, lng);
      expect(result).toEqual({ ok: false, address: null, error: 'Service unavailable' });
    });
  });

  describe('searchPlaces', () => {
    const answer = (body: unknown, ok = true) =>
      (global.fetch as any).mockResolvedValue({ ok, status: ok ? 200 : 503, json: async () => body });

    it('looks for places in Indonesia, in the language of the app', async () => {
      answer([
        { lat: '-6.9218457', lon: '107.6070833', display_name: 'Kota Bandung, Jawa Barat, Indonesia' },
      ]);
      await i18n.changeLanguage('id');

      expect(await searchPlaces('bandung')).toEqual({
        ok: true,
        places: [{ lat: -6.9218457, lng: 107.6070833, label: 'Kota Bandung, Jawa Barat, Indonesia' }],
      });

      const url = new URL((fetch as any).mock.calls[0][0]);
      expect(url.origin + url.pathname).toBe('https://nominatim.openstreetmap.org/search');
      expect(Object.fromEntries(url.searchParams)).toMatchObject({
        q: 'bandung',
        countrycodes: 'id',
        'accept-language': 'id',
        limit: '5',
      });
    });

    it('skips what it cannot put on a map', async () => {
      answer([{ lat: 'x', lon: '107', display_name: 'A' }, { lat: '1', lon: '2' }]);
      expect(await searchPlaces('a')).toEqual({ ok: true, places: [] });
    });

    it('says so when the search fails', async () => {
      answer({}, false);
      expect(await searchPlaces('a')).toEqual({
        ok: false,
        error: 'The search did not work. Try again, or pick the place on the map.',
      });
    });
  });
});
