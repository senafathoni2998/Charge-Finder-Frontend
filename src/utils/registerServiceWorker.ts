// Registers the Charge Finder service worker (public/sw.js) that powers install +
// offline support. Kept out of the SW itself so the page-side glue — gating to
// production, deferring to load, and noticing an update — stays testable in jsdom.

export type RegisterServiceWorkerOptions = {
  /** Whether to register at all. Defaults to `import.meta.env.PROD`. */
  enabled?: boolean;
  /** Called when there is a newer version of the app than the one on this page. */
  onUpdate: () => void;
};

/**
 * Compares this page with the start page that the new worker fetched. The name of the
 * script in it changes with every version.
 */
const isOutdated = async (): Promise<boolean> => {
  const script = document.querySelector('script[type="module"][src]');
  const newest = await (await caches.match("/index.html"))?.text();
  return Boolean(script && newest && !newest.includes(script.getAttribute("src")!));
};

/** Names what this page has loaded of the app, for a worker that has not seen it. */
const nameLoadedFiles = (worker: ServiceWorker | null) =>
  worker?.postMessage({
    type: "KEEP",
    files: performance
      .getEntriesByType("resource")
      .map(({ name }) => name)
      .filter((name) => name.startsWith(`${window.location.origin}/assets/`)),
  });

export function registerServiceWorker({
  enabled = import.meta.env.PROD,
  onUpdate,
}: RegisterServiceWorkerOptions): void {
  if (!enabled) return;
  if (typeof window === "undefined") return;
  if (!("serviceWorker" in navigator)) return;

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    nameLoadedFiles(navigator.serviceWorker.controller);
    // The page goes on as it is: somebody may be filling in a form. And whoever opened
    // the app after the release has the new version already.
    isOutdated().then(
      (outdated) => outdated && onUpdate(),
      () => {},
    );
  });

  const register = () => {
    // Failures are non-fatal — the app runs fine without offline support.
    navigator.serviceWorker.register("/sw.js").catch(() => {});
    navigator.serviceWorker.ready.then(({ active }) => nameLoadedFiles(active));
  };

  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}
