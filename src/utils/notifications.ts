// Thin wrapper around the browser Notification API for charging alerts (charge
// complete / notify-me-at-X%) that this page raises itself, so only while it is open.
// See push.ts for the ones that the server sends, which arrive without it.
// Every function degrades gracefully where the API is unavailable or denied.

// The Notification.permission values plus an "unsupported" sentinel. Spelled out
// (rather than the DOM `NotificationPermission` type) so the lint no-undef rule,
// which doesn't resolve ambient DOM type names, stays quiet.
export type NotificationSupport =
  | "default"
  | "granted"
  | "denied"
  | "unsupported";

export const isNotificationSupported = (): boolean =>
  typeof window !== "undefined" && "Notification" in window;

export const getNotificationPermission = (): NotificationSupport =>
  isNotificationSupported() ? Notification.permission : "unsupported";

/**
 * Requests permission if it hasn't been decided yet. Must be called from a user
 * gesture (e.g. starting a charge). Returns the resulting permission, or
 * "unsupported" when the API is absent.
 */
export const requestNotificationPermission =
  async (): Promise<NotificationSupport> => {
    if (!isNotificationSupported()) return "unsupported";
    if (Notification.permission !== "default") return Notification.permission;
    try {
      return await Notification.requestPermission();
    } catch {
      return Notification.permission;
    }
  };

/**
 * Shows an OS notification if supported AND permission is granted. Returns true
 * when a notification was actually shown. `tag` collapses repeat notifications for
 * the same session so they don't stack.
 */
export const showBrowserNotification = async (
  title: string,
  options: { body?: string; tag?: string } = {}
): Promise<boolean> => {
  if (!isNotificationSupported() || Notification.permission !== "granted") {
    return false;
  }
  try {
    const { body, tag } = options;
    // Chrome on Android refuses the other way.
    const worker = await navigator.serviceWorker?.getRegistration();
    if (worker) {
      await worker.showNotification(title, {
        body,
        tag,
        icon: "/icon-192.png",
        data: { url: window.location.pathname },
      });
    } else {
      new Notification(title, { body, tag });
    }
    return true;
  } catch {
    return false;
  }
};
