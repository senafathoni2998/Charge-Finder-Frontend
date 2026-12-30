import { describe, expect, it } from "vitest";
import { onlyThePage } from "../visits";

describe("onlyThePage", () => {
  it.each([
    // The map has its place in the address, which can be where somebody lives.
    ["https://app.test/?map=15/-6.2088/106.8456", "https://app.test/"],
    ["https://app.test/login?next=%2F%3Fmap%3D15%2F-6.2%2F106.8", "https://app.test/login"],
    // And this is the code from an email.
    ["https://app.test/reset-password#a.b.c", "https://app.test/reset-password"],
    ["https://app.test/station/s1", "https://app.test/station/s1"],
  ])("tells whoever counts the visits no more than the page: %s", (url, page) => {
    expect(onlyThePage({ type: "pageview", url })).toEqual({ type: "pageview", url: page });
  });
});
