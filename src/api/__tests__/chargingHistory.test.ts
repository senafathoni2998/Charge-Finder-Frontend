import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchChargingHistory, fetchChargingMonth } from '../chargingHistory';

describe('chargingHistory API', () => {
  const baseUrl = 'http://localhost:3000';

  beforeEach(() => {
    vi.stubEnv('VITE_APP_BACKEND_URL', baseUrl);
    global.fetch = vi.fn();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  describe('fetchChargingHistory', () => {
    it('should load charging history successfully', async () => {
      const mockHistory = [{ id: 'ticket-1', date: '2023-01-01' }];
      (global.fetch as any).mockResolvedValue({
        ok: true,
        json: async () => ({ history: mockHistory }),
      });

      const result = await fetchChargingHistory();
      expect(result).toEqual({ ok: true, history: mockHistory });
      expect(fetch).toHaveBeenCalledWith(`${baseUrl}/profile/charging-history`, expect.objectContaining({ method: 'GET' }));
    });

    it('should return empty list on error', async () => {
      (global.fetch as any).mockResolvedValue({
        ok: false,
        json: async () => ({ message: 'Error' }),
      });

      const result = await fetchChargingHistory();
      expect(result).toEqual({ ok: false, history: [], error: 'Error' });
    });
  });

  describe('fetchChargingMonth', () => {
    const answer = (ok: boolean, body: object) =>
      vi.mocked(fetch).mockResolvedValue({ ok, json: async () => body } as Response);

    // The server does not know where somebody lives, so it is told when the month starts.
    it.each([
      [new Date(2026, 11, 1), new Date(2027, 0, 1)],
      [new Date(2027, 1, 1), new Date(2027, 2, 1)],
    ])('asks for the month as it is where the driver is, %s', async (from, to) => {
      const month = { history: [{ _id: 'h1' }], total: { sessions: 1, deliveredKwh: 20, amountIdr: 50000, unpriced: 0 } };
      answer(true, month);
      expect(await fetchChargingMonth(from)).toEqual({ ok: true, ...month });

      const asked = new URL(String(vi.mocked(fetch).mock.calls[0][0]));
      expect(asked.pathname).toBe('/profile/charging-history');
      expect(Object.fromEntries(asked.searchParams)).toEqual({
        from: from.toISOString(),
        to: to.toISOString(),
      });
    });

    it('says what went wrong', async () => {
      answer(false, { message: 'Error' });
      expect(await fetchChargingMonth(new Date(2026, 11, 1))).toEqual({ ok: false, error: 'Error' });
    });

    it('does not take an answer without a total for an empty month', async () => {
      answer(true, { history: [] });
      expect(await fetchChargingMonth(new Date(2026, 11, 1))).toMatchObject({ ok: false });
    });
  });
});
