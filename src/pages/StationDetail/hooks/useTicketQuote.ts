import { useCallback, useEffect, useState } from "react";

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
  /** Nothing is asked for a size that cannot be sold: 0, less than that, or NaN. */
  ticketKwh: number;
  chargingSpeed?: string | null;
};

type Answer = {
  /** The request this answers. */
  request: string;
  quote: TicketQuote | null;
  error: string | null;
};

export const useTicketQuote = ({
  stationId,
  ticketKwh,
  chargingSpeed,
}: UseTicketQuoteArgs) => {
  const [answer, setAnswer] = useState<Answer | null>(null);
  // The same for every amount, so it is known from the first price on.
  const [payable, setPayable] = useState<boolean | null>(null);
  const [attempt, setAttempt] = useState(0);
  const request =
    stationId && ticketKwh > 0
      ? `${stationId}/${ticketKwh}/${chargingSpeed}/${attempt}`
      : null;

  useEffect(() => {
    if (!request || !stationId) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const result = await fetchTicketQuote({
        stationId,
        ticketKwh,
        chargingSpeed,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (result.quote) setPayable(result.quote.payable);
      setAnswer({
        request,
        quote: result.ok ? (result.quote ?? null) : null,
        error: result.ok ? null : (result.error ?? ""),
      });
    }, QUOTE_DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [request, stationId, ticketKwh, chargingSpeed]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  // The price of another amount is not a price for this one.
  const current = request && answer?.request === request ? answer : null;

  return {
    quote: current?.quote ?? null,
    loading: request !== null && !current,
    error: current?.error ?? null,
    /** Whether a ticket has to be paid for real. Null until the first price. */
    payable,
    /** Asks for the same quote again. */
    retry,
  };
};
