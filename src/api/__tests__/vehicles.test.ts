import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchMyVehicles } from '../vehicles';

describe('vehicles API', () => {
  const baseUrl = 'http://localhost:3000';

  beforeEach(() => {
    vi.stubEnv('VITE_APP_BACKEND_URL', baseUrl);
    global.fetch = vi.fn();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  describe('fetchMyVehicles', () => {
    it('returns the list, or an error without one', async () => {
      (global.fetch as any).mockResolvedValue({
        ok: true,
        json: async () => ({ vehicles: [{ id: 'v1' }] }),
      });
      expect(await fetchMyVehicles()).toEqual({ ok: true, vehicles: [{ id: 'v1' }] });
      expect(fetch).toHaveBeenCalledWith(`${baseUrl}/vehicles`, expect.objectContaining({ method: 'GET' }));

      (global.fetch as any).mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({ message: 'Not authenticated.' }),
      });
      expect(await fetchMyVehicles()).toEqual({ ok: false, vehicles: [], error: 'Not authenticated.' });
    });
  });
});
