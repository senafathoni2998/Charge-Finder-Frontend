import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveJson } from "../saveFile";

describe("saveJson", () => {
  let saved: { name: string; href: string } | null;
  let content: Blob | null;

  beforeEach(() => {
    vi.useFakeTimers();
    saved = content = null;
    URL.createObjectURL = vi.fn((blob) => {
      content = blob as Blob;
      return "blob:copy";
    });
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      saved = { name: this.download, href: this.href };
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("hands over a file that people can read as well", async () => {
    saveJson("copy.json", { name: "Sari" });
    expect(saved).toEqual({ name: "copy.json", href: "blob:copy" });
    expect(content?.type).toBe("application/json");
    expect(await content?.text()).toBe('{\n  "name": "Sari"\n}\n');
    expect(document.querySelector("a")).toBeNull();
  });

  // Some browsers only read it after they have asked where to put it.
  it("gives the memory back, but not at once", () => {
    saveJson("copy.json", {});
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:copy");
  });
});
