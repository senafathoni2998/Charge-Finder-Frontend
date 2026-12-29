import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  cancelTicketRequest,
  fetchActiveTicketForStation,
  fetchTicketQuote,
  requestChargingTicket,
} from '../tickets';

describe('tickets API', () => {
  const baseUrl = 'http://localhost:3000';

  beforeEach(() => {
    vi.stubEnv('VITE_APP_BACKEND_URL', baseUrl);
    global.fetch = vi.fn();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  describe('requestChargingTicket', () => {
    const validParams = { stationId: 'station-123', ticketKwh: 10, expectedAmountIdr: 0 };

    it('should return error if stationId is missing', async () => {
      const result = await requestChargingTicket({ stationId: '' });
      expect(result).toEqual({ ok: false, error: "Station is missing." });
    });

    it('should request ticket successfully', async () => {
      const mockTicket = { id: 'ticket-1', kwh: 10 };
      (global.fetch as any).mockResolvedValue({
        ok: true,
        json: async () => ({ ticket: mockTicket }),
      });

      const result = await requestChargingTicket(validParams);
      expect(result).toEqual({ ok: true, ticket: mockTicket });
      expect(fetch).toHaveBeenCalledWith(`${baseUrl}/stations/request-ticket`, expect.objectContaining({
        method: 'POST',
        body: JSON.stringify(validParams),
      }));
    });
  });

  describe('fetchTicketQuote', () => {
    const quote = { amountIdr: 54_000, currency: 'IDR' };
    const ask = async (body: object) => {
      vi.mocked(fetch).mockResolvedValue({ ok: true, json: async () => body } as Response);
      return fetchTicketQuote({ stationId: 's1', ticketKwh: 20 });
    };

    it('says whether it has to be paid for real', async () => {
      expect(await ask({ quote, payment: 'MIDTRANS' })).toEqual({
        ok: true,
        quote: { ...quote, payable: true },
      });
      expect((await ask({ quote, payment: 'SIMULATED' })).quote).toMatchObject({ payable: false });
      // A server from before there were payments.
      expect((await ask({ quote })).quote).toMatchObject({ payable: false });
      expect((await ask({ quote: null })).quote).toBeNull();
    });
  });

  describe('cancelTicketRequest', () => {
    it('says how the refund is going', async () => {
      vi.mocked(fetch).mockResolvedValue({
        ok: true,
        json: async () => ({ message: 'Ticket cancelled.', refund: 'DONE' }),
      } as Response);
      expect(await cancelTicketRequest('s1')).toEqual({ ok: true, refund: 'DONE' });
      expect(fetch).toHaveBeenCalledWith(
        `${baseUrl}/stations/cancel-ticket`,
        expect.objectContaining({ method: 'POST', body: JSON.stringify({ stationId: 's1' }) }),
      );
    });

    it('passes on why it did not work', async () => {
      vi.mocked(fetch).mockResolvedValue({
        ok: false,
        json: async () => ({ message: 'Active ticket not found.' }),
      } as Response);
      expect(await cancelTicketRequest('s1')).toEqual({
        ok: false,
        error: 'Active ticket not found.',
      });
    });
  });

  describe('fetchActiveTicketForStation', () => {
    const stationId = 'station-123';

    it('should return error if stationId is missing', async () => {
      const result = await fetchActiveTicketForStation('');
      expect(result).toEqual({ ok: false, error: "Station is missing." });
    });

    it('should fetch active ticket successfully', async () => {
      const mockTicket = { id: 'ticket-1', status: 'active' };
      (global.fetch as any).mockResolvedValue({
        ok: true,
        json: async () => ({ ticket: mockTicket }),
      });

      const result = await fetchActiveTicketForStation(stationId);
      expect(result).toEqual({ ok: true, ticket: mockTicket });
      expect(fetch).toHaveBeenCalledWith(`${baseUrl}/stations/${stationId}/active-ticket`, expect.objectContaining({ method: 'GET' }));
    });
  });
});
