import i18n from "../i18n";
import { apiRequest } from "./client";

type Answer = { ok: true } | { ok: false; error?: string };

/** The key of the server's notifications, or null when it sends none. */
export const fetchPushKey = async (): Promise<string | null> => {
  const res = await apiRequest<{ key?: string | null }>("/push/key");
  return res.ok ? (res.data?.key ?? null) : null;
};

/** Lets the server send notifications to this browser. */
export const savePushDevice = async ({
  endpoint,
  keys,
}: PushSubscriptionJSON): Promise<Answer> => {
  const res = await apiRequest("/push/subscriptions", {
    method: "POST",
    body: { endpoint, keys, language: i18n.language },
  });
  return res.ok ? { ok: true } : { ok: false, error: res.error };
};

export const forgetPushDevice = async (endpoint: string): Promise<Answer> => {
  const res = await apiRequest("/push/subscriptions", {
    method: "DELETE",
    body: { endpoint },
  });
  return res.ok ? { ok: true } : { ok: false, error: res.error };
};

export type Watch = {
  ok: boolean;
  /** Whether the server can say it at all. */
  available: boolean;
  /** Until when somebody hears of a free port, if they asked to. */
  until: string | null;
};

const watchPath = (stationId: string) =>
  `/stations/${encodeURIComponent(stationId)}/watch`;

/** Whether somebody hears when a port is free here. */
export const fetchWatch = async (
  stationId: string,
  signal?: AbortSignal,
): Promise<Watch> => {
  const res = await apiRequest<Partial<Watch>>(watchPath(stationId), { signal });
  return {
    ok: res.ok,
    available: res.ok && res.data?.available === true,
    until: res.ok ? (res.data?.until ?? null) : null,
  };
};

export const startWatch = async (
  stationId: string,
): Promise<{ ok: true; until: string } | { ok: false; error?: string }> => {
  const res = await apiRequest<{ until?: string }>(watchPath(stationId), {
    method: "POST",
  });
  return res.ok && res.data?.until
    ? { ok: true, until: res.data.until }
    : { ok: false, error: res.ok ? undefined : res.error };
};

export const stopWatch = async (stationId: string): Promise<Answer> => {
  const res = await apiRequest(watchPath(stationId), { method: "DELETE" });
  return res.ok ? { ok: true } : { ok: false, error: res.error };
};
