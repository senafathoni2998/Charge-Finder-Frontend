import { useCallback, useEffect, useRef, useState } from "react";
import {
  cancelChargingSession,
  completeChargingSession,
  startChargingSession,
} from "../../../api/charging";
import { fetchChargingHistory } from "../../../api/chargingHistory";
import {
  cancelTicketRequest,
  fetchActiveTicketForStation,
  requestChargingTicket,
  type CancelTicketResult,
} from "../../../api/tickets";
import type { ChargingSpeed, ConnectorType } from "../../../models/model";
import { checkSession } from "../../../utils/session";
import {
  applyMessage,
  NO_SESSION,
  sessionFromHistory,
  sessionFromTicket,
  stopSession,
  type ChargingSession,
} from "../chargingSession";
import { buildChargingSocketUrl, toProgressPercent } from "../parsing";

// Never hold back the page's main button longer than this while asking whether there
// is a ticket (a request may take up to 15 s to give up).
const CHECKING_CAP_MS = 5000;

// WebSocket reconnect pacing. Full jitter over an exponentially growing ceiling:
// a redeploy disconnects every client at the same instant, so a fixed backoff
// would bring them all back in lockstep.
const RECONNECT_BASE_DELAY_MS = 1000;
const RECONNECT_MAX_DELAY_MS = 30_000;

// How often to look whether a ticket has been paid.
const PAYMENT_POLL_MS = 5000;

// How the server closes the connection of somebody who is no longer signed in.
const NOT_ALLOWED = 1008;

export type Result = { ok: true } | { ok: false; error?: string };
/** `payAt` is where to pay for it. Without that it can be used at once. */
export type BuyResult =
  | { ok: true; payAt?: string }
  | { ok: false; error?: string };

type SessionEvents = {
  onStarted: () => void;
  /** The battery reached the percentage the driver asked to be told about. */
  onTarget: (percent: number | null) => void;
  onEnded: (outcome: ChargingSession["outcome"]) => void;
  /** The ticket is gone, because nobody paid for it in time. */
  onUnpaid: () => void;
};

/**
 * The driver's ticket and charging session at one station.
 *
 * Progress is pushed by the server over a WebSocket. While that is down, the same
 * figures are fetched with plain requests, so a dropped connection, or a network that
 * blocks WebSockets, does not leave the page showing old numbers as if they were live.
 */
export function useChargingSession({
  stationId,
  signedIn,
  ...events
}: { stationId: string | undefined; signedIn: boolean } & SessionEvents) {
  const [session, setSession] = useState<ChargingSession>(NO_SESSION);
  const [checking, setChecking] = useState(signedIn);
  // Neither the socket nor a request can say how charging is going right now.
  const [stale, setStale] = useState(false);

  // Requests and socket messages arrive at any time, so they read the session from
  // here instead of from the render they started in.
  const sessionRef = useRef(session);
  const update = useCallback((next: ChargingSession) => {
    sessionRef.current = next;
    setSession(next);
  }, []);

  const eventsRef = useRef<SessionEvents>(events);
  useEffect(() => {
    eventsRef.current = events;
  });

  /**
   * Takes over the driver's current ticket, or that there is none, from the server.
   *
   * It moves on to an older ticket, or to none, once one is used up. So charging that
   * was going on has then ended without us hearing about it. The history knows how.
   */
  const takeOver = useCallback(
    async (payload: unknown) => {
      const current = sessionFromTicket(payload);
      const { status } = sessionRef.current;
      if (status === "done") {
        // How it went stays on screen, and the driver can go on with a ticket that is
        // left. One in use is the one that has just ended.
        if (current.status === "idle") {
          update({ ...sessionRef.current, ticket: current.ticket });
        }
        return;
      }
      if (status === "idle" || current.status === "charging" || !stationId) {
        const before = sessionRef.current.ticket;
        update(current);
        if (before?.payment?.isPaid === false && !current.ticket) {
          eventsRef.current.onUnpaid();
        }
        return;
      }
      const { history } = await fetchChargingHistory();
      const running = sessionRef.current;
      if (running.status !== "charging") return;
      const ended = sessionFromHistory(running, history);
      update({ ...ended, ticket: current.ticket });
      eventsRef.current.onEnded(ended.outcome);
    },
    [stationId, update],
  );

  /** Asks the server for the current ticket. False when it could not say. */
  const ask = useCallback(
    async (signal?: AbortSignal): Promise<boolean> => {
      if (!stationId) return false;
      const result = await fetchActiveTicketForStation(stationId, signal);
      if (signal?.aborted || !result.ok) return false;
      await takeOver(result.ticket);
      return true;
    },
    [stationId, takeOver],
  );

  useEffect(() => {
    if (!signedIn || !stationId) return;
    const controller = new AbortController();
    const stopWaiting = () => setChecking(false);
    const cap = setTimeout(stopWaiting, CHECKING_CAP_MS);
    void fetchActiveTicketForStation(stationId, controller.signal).then(
      async (result) => {
        if (controller.signal.aborted) return;
        // Unless something newer is known by now, such as a ticket just bought.
        if (result.ok && sessionRef.current === NO_SESSION) {
          await takeOver(result.ticket);
        }
        stopWaiting();
      },
    );
    return () => {
      clearTimeout(cap);
      controller.abort();
    };
  }, [signedIn, stationId, takeOver]);

  useEffect(() => {
    // The server only talks to people who are signed in.
    if (!signedIn || !stationId) return;
    const socketUrl = buildChargingSocketUrl(stationId);
    if (!socketUrl) return;

    const controller = new AbortController();
    let socket: WebSocket | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;

    const handleMessage = (payload: Record<string, unknown>) => {
      if (payload.type === "target-reached") {
        eventsRef.current.onTarget(toProgressPercent(payload.notifyAtPercent));
        return;
      }
      if (payload.type === "initial") {
        void takeOver(payload.ticket);
        return;
      }
      const next = applyMessage(sessionRef.current, payload);
      if (next.status === "charging" && next.progress >= 100) {
        void completeChargingSession({ stationId });
      }
      update(next);
      if (payload.type === "started") eventsRef.current.onStarted();
      if (next.status === "done") {
        eventsRef.current.onEnded(next.outcome);
        void ask(controller.signal);
      }
    };

    const connect = () => {
      const next = new WebSocket(socketUrl);
      socket = next;
      let opened = false;
      next.onopen = () => {
        opened = true;
        // The server answers every connection with the current ticket, which also
        // makes up for anything missed while disconnected.
        attempt = 0;
        setStale(false);
      };
      next.onmessage = (event) => {
        if (controller.signal.aborted) return;
        let payload: Record<string, unknown>;
        try {
          payload = JSON.parse(event.data);
        } catch {
          return;
        }
        handleMessage(payload);
      };
      next.onerror = () => next.close();
      next.onclose = ({ code }) => {
        if (controller.signal.aborted) return;
        // A browser does not say why it could not connect. Not being let in is one.
        if (!opened || code === NOT_ALLOWED) void checkSession();
        const ceiling = Math.min(
          RECONNECT_MAX_DELAY_MS,
          RECONNECT_BASE_DELAY_MS * 2 ** attempt,
        );
        attempt += 1;
        retryTimer = setTimeout(connect, Math.random() * ceiling);
        if (sessionRef.current.status !== "charging") return;
        void ask(controller.signal).then((fresh) => {
          if (!controller.signal.aborted) setStale(!fresh);
        });
      };
    };

    connect();
    return () => {
      controller.abort();
      clearTimeout(retryTimer);
      socket?.close();
    };
  }, [ask, signedIn, stationId, takeOver, update]);

  // It can be paid on a phone while this page is open on a computer.
  const { ticket } = session;
  const waitsForPayment =
    signedIn && ticket?.payment != null && !ticket.payment.isPaid;
  useEffect(() => {
    if (!waitsForPayment) return;
    const controller = new AbortController();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void ask(controller.signal);
    }, PAYMENT_POLL_MS);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [ask, waitsForPayment]);

  const buy = async (order: {
    connectorType?: ConnectorType;
    chargingSpeed: ChargingSpeed;
    ticketKwh: number;
    expectedAmountIdr: number;
  }): Promise<BuyResult> => {
    if (!stationId) return { ok: false };
    const result = await requestChargingTicket({ stationId, ...order });
    if (!result.ok) {
      // The answer may be all that came too late, and then there is a ticket to pay.
      await ask();
      return { ok: false, error: result.error };
    }
    const bought = sessionFromTicket(result.ticket);
    update(bought);
    const { payment = null } = bought.ticket ?? {};
    return payment?.url && !payment.isPaid
      ? { ok: true, payAt: payment.url }
      : { ok: true };
  };

  const cancelTicket = async (): Promise<CancelTicketResult> => {
    if (!stationId) return { ok: false };
    const { ticket: cancelled } = sessionRef.current;
    const result = await cancelTicketRequest(stationId);
    if (result.ok) {
      update(NO_SESSION);
      void ask();
      return result;
    }
    // The answer may be all that got lost, or another device was first.
    const known = await ask();
    return known && !sessionRef.current.ticket
      ? { ok: true, refund: cancelled?.payment?.isPaid ? "PENDING" : null }
      : result;
  };

  const start = async (choice: {
    connectorType: ConnectorType;
    vehicleId: string;
    batteryPercent: number | null;
    notifyAtPercent: number | null;
  }): Promise<Result> => {
    if (!stationId) return { ok: false };
    const result = await startChargingSession({ stationId, ...choice });
    if (!result.ok) return { ok: false, error: result.error };
    update(sessionFromTicket(result.ticket));
    return { ok: true };
  };

  const stop = async (): Promise<Result> => {
    if (!stationId) return { ok: false };
    const result = await cancelChargingSession({ stationId });
    if (!result.ok) {
      // The answer may be all that got lost.
      const known = await ask();
      return known && sessionRef.current.status !== "charging"
        ? { ok: true }
        : { ok: false, error: result.error };
    }
    update(stopSession(sessionRef.current, result.ticket));
    void ask();
    return { ok: true };
  };

  return {
    // Signing out ends it on this screen.
    session: signedIn ? session : NO_SESSION,
    checking: signedIn && checking,
    stale,
    buy,
    cancelTicket,
    start,
    stop,
  };
}
