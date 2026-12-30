import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import store from "../../../app/store";
import { logout, storedAuth } from "../../../features/auth/authSlice";
import GoogleReturnPage, { googleReturnLoader } from "../index";

const answer = vi.fn<() => Promise<Response>>();
// The way the server has it: with _id, and no id.
const SARI = { _id: "u1", name: "Sari", email: "sari@gmail.com", role: "user", hasPassword: false };

const open = (address: string) => {
  const router = createMemoryRouter(
    [
      { path: "/login/google", Component: GoogleReturnPage, loader: googleReturnLoader },
      { path: "*", element: <p>Another page</p> },
    ],
    { initialEntries: ["/", address] },
  );
  render(<RouterProvider router={router} />);
  const at = () => router.state.location.pathname + router.state.location.search;
  return { router, at };
};

describe("coming back from Google", () => {
  beforeEach(() => {
    window.localStorage.clear();
    store.dispatch(logout());
    vi.stubEnv("VITE_APP_BACKEND_URL", "https://api.test/api");
    answer.mockReset().mockImplementation(async () => Response.json({ user: SARI }));
    vi.stubGlobal("fetch", (url: string) => {
      expect(url).toBe("https://api.test/api/profile");
      return answer();
    });
  });

  it("signs in here as well, and goes on to where they were going", async () => {
    const { router, at } = open("/login/google?next=%2Fstation%2Fs1%3Fa%3Db");
    await waitFor(() => expect(at()).toBe("/station/s1?a=b"));
    expect(store.getState().auth).toMatchObject({
      isAuthenticated: true,
      userId: "u1",
      name: "Sari",
      email: "sari@gmail.com",
      role: "user",
    });
    // Also when the app opens the next time.
    expect(storedAuth()).toMatchObject({ isAuthenticated: true, userId: "u1", email: "sari@gmail.com" });
    // Back does not lead here again.
    await router.navigate(-1);
    expect(at()).toBe("/");
  });

  // The page about privacy says that it only stays when they asked for that.
  it.each([
    [null, null],
    ["sari@gmail.com", "sari@gmail.com"],
    ["budi@gmail.com", null],
  ])("does not leave the address behind for the next one (before: %s)", async (before, after) => {
    if (before) window.localStorage.setItem("cf_login_email", before);
    const { at } = open("/login/google?next=%2Ftrip");
    await waitFor(() => expect(at()).toBe("/trip"));
    expect(window.localStorage.getItem("cf_login_email")).toBe(after);
  });

  it("never goes on to another website", async () => {
    const { at } = open("/login/google?next=%2F%2Fevil.test");
    await waitFor(() => expect(at()).toBe("/"));
  });

  // Without a word somebody would try it, and take their account for broken.
  it("says so when the password they had does not work any more", async () => {
    const { at } = open("/login/google?next=%2Ftrip&password=gone");
    expect(
      await screen.findByRole("heading", { name: "Your old password no longer works" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveTextContent(/sari@gmail\.com/);
    expect(store.getState().auth.isAuthenticated).toBe(true);
    fireEvent.click(screen.getByRole("link", { name: "Go on" }));
    await waitFor(() => expect(at()).toBe("/trip"));
  });

  it("does not say so because of a link that somebody made up", async () => {
    answer.mockImplementation(async () => Response.json({ user: { ...SARI, hasPassword: true } }));
    const { at } = open("/login/google?next=%2Ftrip&password=gone");
    await waitFor(() => expect(at()).toBe("/trip"));
  });

  it("says why when this browser does not keep them signed in", async () => {
    answer.mockImplementation(async () => Response.json({ message: "x" }, { status: 401 }));
    open("/login/google?next=%2Ftrip");
    expect(await screen.findByRole("alert")).toHaveTextContent(/did not keep you signed in/);
    expect(store.getState().auth.isAuthenticated).toBe(false);
    expect(screen.getByRole("link", { name: "Back to sign in" })).toHaveAttribute(
      "href",
      "/login?next=%2Ftrip",
    );
  });

  it("can be tried again without a connection", async () => {
    answer.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const { at } = open("/login/google?next=%2Ftrip");
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(at()).toBe("/login/google?next=%2Ftrip");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(at()).toBe("/trip"));
  });
});
