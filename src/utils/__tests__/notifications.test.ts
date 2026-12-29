import { describe, it, expect, vi, afterEach } from "vitest";
import {
  isNotificationSupported,
  getNotificationPermission,
  requestNotificationPermission,
  showBrowserNotification,
} from "../notifications";

class MockNotification {
  static permission: NotificationPermission = "default";
  static requestPermission = vi.fn();
  static instances: MockNotification[] = [];
  title: string;
  options: unknown;
  constructor(title: string, options?: unknown) {
    this.title = title;
    this.options = options;
    MockNotification.instances.push(this);
  }
}

const installNotification = (permission: NotificationPermission = "default") => {
  MockNotification.permission = permission;
  MockNotification.requestPermission = vi.fn().mockResolvedValue(permission);
  MockNotification.instances = [];
  (window as unknown as { Notification: unknown }).Notification =
    MockNotification;
};
const removeNotification = () => {
  delete (window as unknown as { Notification?: unknown }).Notification;
};

afterEach(() => removeNotification());

describe("notifications util", () => {
  describe("isNotificationSupported", () => {
    it("is false when the Notification API is absent", () => {
      removeNotification();
      expect(isNotificationSupported()).toBe(false);
    });
    it("is true when present", () => {
      installNotification();
      expect(isNotificationSupported()).toBe(true);
    });
  });

  describe("getNotificationPermission", () => {
    it("returns 'unsupported' when absent", () => {
      removeNotification();
      expect(getNotificationPermission()).toBe("unsupported");
    });
    it("returns the current permission when present", () => {
      installNotification("granted");
      expect(getNotificationPermission()).toBe("granted");
    });
  });

  describe("requestNotificationPermission", () => {
    it("returns 'unsupported' when absent", async () => {
      removeNotification();
      expect(await requestNotificationPermission()).toBe("unsupported");
    });
    it("does not prompt again once the permission is decided", async () => {
      installNotification("granted");
      expect(await requestNotificationPermission()).toBe("granted");
      expect(MockNotification.requestPermission).not.toHaveBeenCalled();
    });
    it("prompts when the permission is still default", async () => {
      installNotification("default");
      MockNotification.requestPermission.mockResolvedValue("granted");
      expect(await requestNotificationPermission()).toBe("granted");
      expect(MockNotification.requestPermission).toHaveBeenCalledTimes(1);
    });
  });

  describe("showBrowserNotification", () => {
    afterEach(() => Reflect.deleteProperty(navigator, "serviceWorker"));
    const withWorker = (worker: unknown) =>
      Object.defineProperty(navigator, "serviceWorker", {
        configurable: true,
        value: { getRegistration: async () => worker },
      });

    it("does nothing when permission is not granted", async () => {
      installNotification("denied");
      expect(await showBrowserNotification("Title", { body: "Body" })).toBe(false);
      expect(MockNotification.instances).toHaveLength(0);
    });
    it("does nothing when unsupported", async () => {
      removeNotification();
      expect(await showBrowserNotification("Title")).toBe(false);
    });
    it("shows a notification when permission is granted", async () => {
      installNotification("granted");
      expect(
        await showBrowserNotification("Title", { body: "Body", tag: "charge-1" })
      ).toBe(true);
      expect(MockNotification.instances).toHaveLength(1);
      expect(MockNotification.instances[0].title).toBe("Title");
      expect(MockNotification.instances[0].options).toEqual({
        body: "Body",
        tag: "charge-1",
      });
    });
    // Chrome on Android refuses the other way, so nobody there ever saw one.
    it("goes through the worker where there is one", async () => {
      installNotification("granted");
      const showNotification = vi.fn();
      withWorker({ showNotification });
      expect(await showBrowserNotification("Title", { tag: "charge-1" })).toBe(true);
      expect(showNotification).toHaveBeenCalledWith("Title", {
        body: undefined,
        tag: "charge-1",
        icon: "/icon-192.png",
        data: { url: "/" },
      });
      expect(MockNotification.instances).toHaveLength(0);
    });
    it("says so when the browser refuses", async () => {
      installNotification("granted");
      withWorker({ showNotification: () => Promise.reject(new TypeError("no")) });
      expect(await showBrowserNotification("Title")).toBe(false);
    });
  });
});
