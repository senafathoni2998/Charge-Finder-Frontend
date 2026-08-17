import { useEffect, useRef, useState } from "react";

import { fetchTicketQuote, type TicketQuote } from "../../../api/tickets";

/**
 * Asks the server what a ticket of this size costs.
 *
 * The browser used to compute this itself, duplicating the server's per-speed
 * fallback chain (FAST -> fast ?? base, ULTRA_FAST -> ultra ?? fast ?? base). Two
 * implementations of one pricing rule drift: the figure the user agreed to and
 * the figure the server would charge were free to disagree, and an admin editing
 * the station's rate in between changed the price silently after the user had
 * seen it. Nothing client-side computes an amount now.
 */

// The kWh input is a text field, so a quote per keystroke would be a request per
// keystroke.
const QUOTE_DEBOUNCE_MS = 350;

type UseTicketQuoteArgs = {
  stationId: string | null | undefined;
  ticketKwh: number;
  chargingSpeed?: string | null;
  /** Skip fetching entirely — e.g. before the station has loaded. */
  enabled?: boolean;
};

export type UseTicketQuoteResult = {
  quote: TicketQuote | null;
  loading: boolean;
  error: string | null;
};

export const useTicketQuote = ({
  stationId,
  ticketKwh,
  chargingSpeed,
  enabled = true,
}: UseTicketQuoteArgs): UseTicketQuoteResult => {
  const [quote, setQuote] = useState<TicketQuote | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Monotonic token: an older in-flight response must never overwrite a newer
  // one, which an abort alone does not guarantee (a request can complete just
  // before its signal fires).
  const requestIdRef = useRef(0);

  useEffect(() => {
    if (!enabled || !stationId || !Number.isFinite(ticketKwh) || ticketKwh <= 0) {
      setQuote(null);
      setLoading(false);
      setError(null);
      return;
    }

    const requestId = ++requestIdRef.current;
    const controller = new AbortController();
    setLoading(true);

    const timer = setTimeout(async () => {
      const result = await fetchTicketQuote({
        stationId,
        ticketKwh,
        chargingSpeed,
        signal: controller.signal,
      });

      if (requestId !== requestIdRef.current) return;

      setLoading(false);
      if (result.ok) {
        setQuote(result.quote ?? null);
        setError(null);
        return;
      }
      // Keep the last good quote on screen rather than blanking the price: a
      // stale-but-labelled figure is more useful than an em dash, and the user
      // cannot act on it without a fresh request anyway.
      setError(result.error ?? null);
    }, QUOTE_DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [stationId, ticketKwh, chargingSpeed, enabled]);

  return { quote, loading, error };
};
