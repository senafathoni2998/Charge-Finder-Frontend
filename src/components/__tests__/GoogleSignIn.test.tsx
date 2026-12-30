import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

const options = vi.fn<() => Promise<Response>>();

// It remembers what the server said, so every test starts with a new one.
const show = async (address = "/login", side: "above" | "below" = "below") => {
  const { default: GoogleSignIn } = await import("../GoogleSignIn");
  return render(
    <MemoryRouter initialEntries={[address]}>
      <GoogleSignIn side={side} />
    </MemoryRouter>,
  );
};
const button = () => screen.findByRole("link", { name: "Continue with Google" });

describe("GoogleSignIn", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("VITE_APP_BACKEND_URL", "https://api.test/api");
    options.mockReset().mockResolvedValue(Response.json({ google: true }));
    vi.stubGlobal("fetch", (url: string) => {
      expect(url).toBe("https://api.test/api/auth/options");
      return options();
    });
  });

  // The browser itself goes there, and comes back signed in.
  it("leads to Google by way of the server, and on to where they were going", async () => {
    await show("/login?next=%2Fstation%2Fs1%3Fa%3Db");
    expect(await button()).toHaveAttribute(
      "href",
      "https://api.test/api/auth/google?next=%2Fstation%2Fs1%3Fa%3Db",
    );
  });

  it("does not pass on an address of another website", async () => {
    await show("/login?next=%2F%2Fevil.test");
    expect(await button()).toHaveAttribute("href", "https://api.test/api/auth/google?next=%2F");
  });

  it.each([
    ["is not set up for it", async () => Response.json({ google: false })],
    ["is too old to know", async () => Response.json({ message: "x" }, { status: 401 })],
    ["does not answer", async () => Promise.reject(new TypeError("Failed to fetch"))],
  ])("is not there when the server %s", async (_what, answer) => {
    options.mockImplementation(answer);
    const { container } = await show();
    await waitFor(() => expect(options).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(container).toBeEmptyDOMElement();
  });

  it("stands apart from the form on its side", async () => {
    const { container } = await show("/login", "below");
    await button();
    expect(container).toHaveTextContent(/^orContinue with Google$/);
    cleanup();
    expect((await show("/signup", "above")).container).toHaveTextContent(/^Continue with Googleor$/);
  });

  // It would push the form down while somebody is about to press something.
  it("is there at once on the next page", async () => {
    await show();
    await button();
    cleanup();
    options.mockRejectedValue(new TypeError("Failed to fetch"));
    await show();
    const link = screen.getByRole("link", { name: "Continue with Google" });
    // And stays there: no answer does not mean no.
    await waitFor(() => expect(options).toHaveBeenCalledTimes(2));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(link).toBeInTheDocument();
  });
});
