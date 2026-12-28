import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { registerServiceWorker } from "../registerServiceWorker";

type FakeSW = EventTarget & {
  controller: unknown;
  register: ReturnType<typeof vi.fn>;
  ready: Promise<unknown>;
};

const makeSW = (controller: unknown): FakeSW => {
  const sw = new EventTarget() as FakeSW;
  sw.controller = controller;
  sw.register = vi.fn().mockResolvedValue({});
  sw.ready = new Promise(() => {});
  return sw;
};

const installSW = (sw: FakeSW | undefined) => {
  if (sw === undefined) {
    Reflect.deleteProperty(navigator, "serviceWorker");
    return;
  }
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: sw,
  });
};

const setReadyState = (state: DocumentReadyState) => {
  Object.defineProperty(document, "readyState", {
    configurable: true,
    get: () => state,
  });
};

const pageOf = (version: string) =>
  `<script type="module" crossorigin src="/assets/index-${version}.js"></script>`;

/** The new worker fetches the start page again when it is installed. */
const newestPage = (html: string | null) =>
  vi.stubGlobal("caches", {
    match: vi.fn(async () => (html === null ? undefined : new Response(html))),
  });

describe("registerServiceWorker", () => {
  const onUpdate = vi.fn();
  const takesOver = async (sw: FakeSW) => {
    sw.dispatchEvent(new Event("controllerchange"));
    await new Promise((resolve) => setTimeout(resolve));
  };

  beforeEach(() => {
    onUpdate.mockClear();
    setReadyState("complete");
    document.head.innerHTML = pageOf("one");
    newestPage(pageOf("two"));
  });

  afterEach(() => {
    Reflect.deleteProperty(navigator, "serviceWorker");
    document.head.innerHTML = "";
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe("the files this page has loaded without the worker", () => {
    const file = `${window.location.origin}/assets/index-one.js`;
    beforeEach(() => {
      vi.spyOn(performance, "getEntriesByType").mockReturnValue(
        [file, `${window.location.origin}/app-logo.svg`, "https://tiles.test/assets/1.png"].map(
          (name) => ({ name }) as PerformanceEntry,
        ),
      );
    });

    it("are named to the worker there is", async () => {
      const sw = makeSW(null);
      const postMessage = vi.fn();
      Object.assign(sw, { ready: Promise.resolve({ active: { postMessage } }) });
      installSW(sw);
      registerServiceWorker({ enabled: true, onUpdate });
      await new Promise((resolve) => setTimeout(resolve));

      expect(postMessage).toHaveBeenCalledWith({ type: "KEEP", files: [file] });
    });

    // It throws away what the old one kept. Whoever opened the new version once and then
    // lost the connection got the logo and nothing else.
    it("are named to a new worker as well", async () => {
      const sw = makeSW({ postMessage: vi.fn() });
      installSW(sw);
      registerServiceWorker({ enabled: true, onUpdate });

      const postMessage = vi.fn();
      sw.controller = { postMessage };
      await takesOver(sw);
      expect(postMessage).toHaveBeenCalledWith({ type: "KEEP", files: [file] });
    });
  });

  it("does nothing when disabled", () => {
    const sw = makeSW(null);
    installSW(sw);
    registerServiceWorker({ enabled: false, onUpdate });
    expect(sw.register).not.toHaveBeenCalled();
  });

  it("does nothing when the browser lacks service workers", () => {
    installSW(undefined);
    // Must not throw even though navigator.serviceWorker is absent.
    expect(() => registerServiceWorker({ enabled: true, onUpdate })).not.toThrow();
  });

  it("registers the SW url immediately when the document is already loaded", () => {
    const sw = makeSW(null);
    installSW(sw);
    registerServiceWorker({ enabled: true, onUpdate });
    expect(sw.register).toHaveBeenCalledWith("/sw.js");
  });

  it("defers registration until window load when the document is still loading", () => {
    const sw = makeSW(null);
    installSW(sw);
    setReadyState("loading");

    registerServiceWorker({ enabled: true, onUpdate });
    expect(sw.register).not.toHaveBeenCalled();

    window.dispatchEvent(new Event("load"));
    expect(sw.register).toHaveBeenCalledWith("/sw.js");
  });

  // It reloaded the page by itself, with whatever somebody was filling in.
  it("tells when there is a newer version than this page", async () => {
    const sw = makeSW({ postMessage: vi.fn() });
    installSW(sw);
    registerServiceWorker({ enabled: true, onUpdate });

    await takesOver(sw);
    expect(onUpdate).toHaveBeenCalledTimes(1);
  });

  // Whoever opens the app after a release gets the new page at once. Its worker comes a
  // moment later.
  it("says nothing to a page that is the newest one", async () => {
    const sw = makeSW({ postMessage: vi.fn() });
    installSW(sw);
    newestPage(pageOf("one"));
    registerServiceWorker({ enabled: true, onUpdate });

    await takesOver(sw);
    expect(onUpdate).not.toHaveBeenCalled();

    newestPage(pageOf("two"));
    await takesOver(sw);
    expect(onUpdate).toHaveBeenCalledTimes(1);
  });

  it("says nothing on the first visit", async () => {
    const sw = makeSW(null);
    installSW(sw);
    newestPage(pageOf("one"));
    registerServiceWorker({ enabled: true, onUpdate });

    await takesOver(sw);
    expect(onUpdate).not.toHaveBeenCalled();
  });

  // Reloading with Shift skips the worker, so the page starts without one. The next
  // version was taken for the first visit, and nobody heard of it.
  it("tells a page too that started without a worker", async () => {
    const sw = makeSW(null);
    installSW(sw);
    registerServiceWorker({ enabled: true, onUpdate });

    await takesOver(sw);
    expect(onUpdate).toHaveBeenCalledTimes(1);
  });

  it("says nothing when it cannot tell", async () => {
    const sw = makeSW({ postMessage: vi.fn() });
    installSW(sw);
    registerServiceWorker({ enabled: true, onUpdate });

    newestPage(null);
    await takesOver(sw);
    vi.stubGlobal("caches", { match: () => Promise.reject(new Error("no space")) });
    await takesOver(sw);
    expect(onUpdate).not.toHaveBeenCalled();
  });
});
