import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  fetchPushKey: vi.fn(),
  savePushDevice: vi.fn(),
  forgetPushDevice: vi.fn(),
}));
vi.mock("../../api/push", () => api);

import { isPushPossible, syncPush, turnOffPush, turnOnPush } from "../push";

const KEY = "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8";
const keyBytes = (key: string) =>
  Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** Like the browser's: one subscription at most, made for one key. */
let current: ReturnType<typeof makeSubscription> | null;
const makeSubscription = (key: string) => ({
  endpoint: `https://push.example.test/${Math.random()}`,
  options: { applicationServerKey: keyBytes(key).buffer },
  unsubscribe: vi.fn(async () => {
    current = null;
    return true;
  }),
  toJSON() {
    return { endpoint: this.endpoint, keys: { p256dh: "p", auth: "a" } };
  },
});
const manager = {
  getSubscription: vi.fn(async () => current),
  subscribe: vi.fn(async (options: { applicationServerKey: Uint8Array }) => {
    current = makeSubscription(KEY);
    expect([...options.applicationServerKey]).toEqual([...keyBytes(KEY)]);
    return current;
  }),
};

const permission = { now: "default", answer: "granted" };
class FakeNotification {
  static get permission() {
    return permission.now;
  }
  static requestPermission = vi.fn(async () => (permission.now = permission.answer));
}

const install = () => {
  vi.stubGlobal("Notification", FakeNotification);
  vi.stubGlobal("PushManager", class {});
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { ready: Promise.resolve({ pushManager: manager }) },
  });
};

describe("notifications while the app is closed", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    current = null;
    Object.assign(permission, { now: "default", answer: "granted" });
    api.fetchPushKey.mockResolvedValue({ ok: true, key: KEY });
    api.savePushDevice.mockResolvedValue({ ok: true });
    api.forgetPushDevice.mockResolvedValue({ ok: true });
    install();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, "serviceWorker");
  });

  it("asks first, and then tells the server where this browser is", async () => {
    expect(await turnOnPush()).toBe("on");
    expect(FakeNotification.requestPermission).toHaveBeenCalledTimes(1);
    expect(manager.subscribe).toHaveBeenCalledWith(
      expect.objectContaining({ userVisibleOnly: true }),
    );
    expect(api.savePushDevice).toHaveBeenCalledWith({
      endpoint: current!.endpoint,
      keys: { p256dh: "p", auth: "a" },
    });
  });

  // The first time ever in a browser this takes half a minute, and whoever closes the app
  // before that hears nothing.
  it("says how far it is", async () => {
    const say = vi.fn();
    await turnOnPush(say);
    expect(say.mock.calls).toEqual([["asking"], ["connecting"]]);
    say.mockClear();
    await turnOnPush(say);
    expect(say.mock.calls).toEqual([["connecting"]]);
  });

  it("does not say that it goes on after a no", async () => {
    permission.answer = "denied";
    const say = vi.fn();
    await turnOnPush(say);
    expect(say.mock.calls).toEqual([["asking"]]);
  });

  it("goes on with the subscription there is", async () => {
    current = makeSubscription(KEY);
    expect(await turnOnPush()).toBe("on");
    expect(manager.subscribe).not.toHaveBeenCalled();
    expect(api.savePushDevice).toHaveBeenCalledTimes(1);
  });

  // The browser refuses a new one as long as that of the old key is there.
  it("makes a new one when the server has another key", async () => {
    const old = makeSubscription(KEY.replace("BP4z", "BP4y"));
    current = old;
    expect(await turnOnPush()).toBe("on");
    expect(old.unsubscribe).toHaveBeenCalledTimes(1);
    expect(manager.subscribe).toHaveBeenCalledTimes(1);
  });

  it("says that somebody blocked them", async () => {
    permission.answer = "denied";
    expect(await turnOnPush()).toBe("denied");
    expect(api.fetchPushKey).not.toHaveBeenCalled();
  });

  it("says that they are off when the server sends none", async () => {
    api.fetchPushKey.mockResolvedValue({ ok: true, key: null });
    expect(await turnOnPush()).toBe("off");
    expect(manager.subscribe).not.toHaveBeenCalled();
  });

  // Somebody signs in on the example account, on the computer of somebody whose session has
  // ended. That account gets none, so those of the other one went on.
  it("ends those of the last account when this one gets none", async () => {
    const theirs = makeSubscription(KEY);
    current = theirs;
    permission.now = "granted";
    api.fetchPushKey.mockResolvedValue({ ok: false, key: null });
    await syncPush();
    expect(theirs.unsubscribe).not.toHaveBeenCalled();
    api.fetchPushKey.mockResolvedValue({ ok: true, key: null });
    await syncPush();
    expect(theirs.unsubscribe).toHaveBeenCalledTimes(1);
  });

  // Not "the server sends none": it could not be asked.
  it("says that it did not work without a connection", async () => {
    api.fetchPushKey.mockResolvedValue({ ok: false, key: null });
    expect(await turnOnPush()).toBe("failed");
  });

  it("says that it did not work", async () => {
    api.savePushDevice.mockResolvedValue({ ok: false });
    expect(await turnOnPush()).toBe("failed");
    current = null;
    manager.subscribe.mockRejectedValueOnce(new DOMException("no", "AbortError"));
    expect(await turnOnPush()).toBe("failed");
  });

  // Safari on an iPhone only has them for apps on the home screen.
  it("knows when a browser cannot, and why on an iPhone", async () => {
    vi.stubGlobal("PushManager", undefined);
    Reflect.deleteProperty(window, "PushManager");
    expect(isPushPossible()).toBe(false);
    expect(await turnOnPush()).toBe("unsupported");
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1",
    );
    expect(await turnOnPush()).toBe("needsInstall");
    vi.restoreAllMocks();
  });

  // Which says that it is a Mac, and no Mac has a screen to touch.
  it("knows an iPad", async () => {
    vi.stubGlobal("PushManager", undefined);
    Reflect.deleteProperty(window, "PushManager");
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15",
    );
    expect(await turnOnPush()).toBe("unsupported");
    Object.defineProperty(navigator, "maxTouchPoints", { configurable: true, value: 5 });
    expect(await turnOnPush()).toBe("needsInstall");
    Reflect.deleteProperty(navigator, "maxTouchPoints");
    vi.restoreAllMocks();
  });

  describe("when the app opens", () => {
    it("asks nothing, and only keeps up what was allowed before", async () => {
      await syncPush();
      expect(FakeNotification.requestPermission).not.toHaveBeenCalled();
      expect(api.savePushDevice).not.toHaveBeenCalled();
      permission.now = "granted";
      await syncPush();
      expect(api.savePushDevice).toHaveBeenCalledTimes(1);
    });
  });

  // The next one to sign in here would hear about the car of the last.
  describe("when somebody signs out", () => {
    it("ends them, here and on the server", async () => {
      const mine = makeSubscription(KEY);
      current = mine;
      await turnOffPush();
      expect(api.forgetPushDevice).toHaveBeenCalledWith(mine.endpoint);
      expect(mine.unsubscribe).toHaveBeenCalledTimes(1);
    });

    it("does nothing without a subscription, or without a worker", async () => {
      await turnOffPush();
      expect(api.forgetPushDevice).not.toHaveBeenCalled();
      Reflect.deleteProperty(navigator, "serviceWorker");
      await expect(turnOffPush()).resolves.toBeUndefined();
    });

    it("does not keep anybody signed in when the server is away", async () => {
      vi.useFakeTimers();
      current = makeSubscription(KEY);
      api.forgetPushDevice.mockReturnValue(new Promise(() => {}));
      const done = vi.fn();
      void turnOffPush().then(done);
      await vi.advanceTimersByTimeAsync(3000);
      expect(done).toHaveBeenCalled();
      vi.useRealTimers();
    });
  });
});
