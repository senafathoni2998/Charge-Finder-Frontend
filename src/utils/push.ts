import { fetchPushKey, forgetPushDevice, savePushDevice } from "../api/push";
import {
  getNotificationPermission,
  requestNotificationPermission,
} from "./notifications";

/**
 * Notifications that the server sends, which arrive also when the app is closed. The
 * service worker shows them (public/sw.js).
 */
export type PushState =
  | "on"
  | "denied"
  /** On an iPhone they only exist for an app on the home screen. */
  | "needsInstall"
  | "unsupported"
  /** The server sends none. */
  | "off"
  | "failed";

/** What turning them on is waiting for: somebody's yes, or the server of the browser. */
export type PushProgress = "asking" | "connecting";

// The worker is there within a moment, or not at all, as during development.
const WORKER_WITHIN_MS = 4000;
const GOODBYE_WITHIN_MS = 2000;

const within = <T>(ms: number, work: Promise<T>): Promise<T | null> =>
  Promise.race([
    work,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
  ]);

/** Whether this browser has them. */
export const isPushPossible = (): boolean =>
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  getNotificationPermission() !== "unsupported";

const toBytes = (key: string) =>
  Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (letter) =>
    letter.charCodeAt(0),
  );

const isMadeFor = (subscription: PushSubscription, key: Uint8Array) => {
  const known = subscription.options.applicationServerKey;
  return !known || String(new Uint8Array(known)) === String(key);
};

const connect = async (): Promise<PushState> => {
  const { ok, key } = await fetchPushKey();
  if (!key) {
    // None for this account. Those of the last one here are nobody's business either.
    if (ok) await turnOffPush();
    return ok ? "off" : "failed";
  }
  try {
    const worker = await within(WORKER_WITHIN_MS, navigator.serviceWorker.ready);
    if (!worker) return "failed";
    const applicationServerKey = toBytes(key);

    let subscription = await worker.pushManager.getSubscription();
    // A browser keeps to the key it was asked with first.
    if (subscription && !isMadeFor(subscription, applicationServerKey)) {
      await subscription.unsubscribe();
      subscription = null;
    }
    subscription ??= await worker.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey,
    });
    return (await savePushDevice(subscription.toJSON())).ok ? "on" : "failed";
  } catch {
    return "failed";
  }
};

/** An iPad says that it is a Mac, but no Mac has a screen to touch. */
const isApplePhoneOrTablet = () =>
  /iPhone|iPad/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/**
 * Asks for them and turns them on. From a tap, or a browser does not ask anybody.
 *
 * The first time ever in a browser that can take half a minute. Only when this says "on"
 * does anything arrive with the app closed, so the page has to say how far it is.
 */
export const turnOnPush = async (
  onProgress?: (progress: PushProgress) => void,
): Promise<PushState> => {
  if (!isPushPossible()) {
    return isApplePhoneOrTablet() ? "needsInstall" : "unsupported";
  }
  if (getNotificationPermission() === "default") onProgress?.("asking");
  const permission = await requestNotificationPermission();
  if (permission !== "granted") return "denied";
  onProgress?.("connecting");
  return connect();
};

/** Keeps them on for whoever allowed them before, without asking anything. */
export const syncPush = async (): Promise<void> => {
  if (isPushPossible() && getNotificationPermission() === "granted") {
    await connect();
  }
};

/** Ends them on this browser, whoever they were for. Never holds up signing out. */
export const turnOffPush = async (): Promise<void> => {
  if (!("serviceWorker" in navigator)) return;
  const goodbye = async () => {
    try {
      const worker = await navigator.serviceWorker.ready;
      const subscription = await worker.pushManager.getSubscription();
      if (!subscription) return;
      // Without it the address stops working, also when the server cannot be told.
      await Promise.allSettled([
        forgetPushDevice(subscription.endpoint),
        subscription.unsubscribe(),
      ]);
    } catch {
      // There were none.
    }
  };
  await within(GOODBYE_WITHIN_MS, goodbye());
};
