import { redirect } from "react-router";
import { apiRequest } from "../../api/client";
import store from "../../app/store";
import { logout, updateProfile } from "../../features/auth/authSlice";
import i18n from "../../i18n";
import { persistSessionMessage } from "../../utils/session";
import type { ProfileLoaderData } from "./types";
import {
  clearAuthStorage,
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
    if (result.status === 401 || result.status === 403) {
      persistSessionMessage(
        // The server says why it refuses someone it does know: a suspension.
        result.status === 403
          ? result.error
          : i18n.t("session.expired", { ns: "common" }),
      );
      clearAuthStorage({ setLogoutRedirect: false });
      store.dispatch(logout());
    }
    return { user: null };
  }

  const user = result.data?.user ?? null;
  if (user) {
    const name = text(user.name);
    const region = text(user.region);
    const role = text(user.role);
    store.dispatch(updateProfile({ name, region, role }));
    persistProfileToStorage(name, region, role);
  }
  return { user };
}

// Signs out. Editing the profile and changing the password are forms of their own
// (see profileRequests.ts).
export async function profileAction({ request }: { request: Request }) {
  const formData = await request.formData();
  const intent = String(formData.get("intent") || "");

  if (intent === "logout") {
    try {
      const baseUrl = import.meta.env.VITE_APP_BACKEND_URL;
      if (baseUrl) {
        await fetch(`${baseUrl}/auth/logout`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
        });
      }
    } catch {
      // ignore
    }

    clearAuthStorage();
    store.dispatch(logout());
    return redirect("/");
  }

  return { error: "Unknown action." };
}
