import { redirect } from "react-router";
import { apiRequest } from "../../api/client";
import store from "../../app/store";
import {
  emailChanged,
  logout,
  updateProfile,
} from "../../features/auth/authSlice";
import { turnOffPush } from "../../utils/push";
import { checkSession } from "../../utils/session";
import type { ProfileLoaderData } from "./types";
import {
  clearAuthStorage,
  persistEmailToStorage,
  persistProfileToStorage,
  readStoredAuthToken,
} from "./profileStorage";

const text = (value: string | null | undefined) => value?.trim() || null;

// Loads the account and brings the rest of the app up to date with it.
export async function profileLoader({
  request,
}: {
  request: Request;
}): Promise<ProfileLoaderData> {
  if (!readStoredAuthToken()) return { user: null };

  const result = await apiRequest<ProfileLoaderData>("/profile", {
    signal: request.signal,
  });
  if (!result.ok) {
    // Before the page opens with what the browser remembers of the account.
    if (result.status === 401 || result.status === 403) await checkSession();
    return { user: null };
  }

  const user = result.data?.user ?? null;
  if (user) {
    const name = text(user.name);
    const region = text(user.region);
    const role = text(user.role);
    store.dispatch(updateProfile({ name, region, role }));
    persistProfileToStorage(name, region, role);
    const email = text(user.email);
    if (email) {
      store.dispatch(emailChanged(email));
      persistEmailToStorage(email);
    }
  }
  return { user };
}

// Signs out. Editing the profile and changing the password are forms of their own
// (see profileRequests.ts).
export async function profileAction({ request }: { request: Request }) {
  const formData = await request.formData();
  const intent = String(formData.get("intent") || "");

  if (intent === "logout") {
    // First, because the server only does that for whoever is signed in.
    await turnOffPush();
    await apiRequest("/auth/logout", { method: "POST" });
    // Whatever came of that, this browser forgets the account.
    clearAuthStorage();
    store.dispatch(logout());
    return redirect("/");
  }

  return { error: "Unknown action." };
}
