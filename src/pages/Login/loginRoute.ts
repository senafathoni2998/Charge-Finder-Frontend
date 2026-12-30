import store from "../../app/store";
import { apiRequest } from "../../api/client";
import { sessionWasNotKept } from "../../api/session";
import i18n from "../../i18n";
import { login, type SignedInUser } from "../../features/auth/authSlice";
import { getRememberedLoginEmail, persistLoginSession } from "./loginStorage";

export type LoginRequestResult =
  | { ok: true; email: string }
  | {
      ok: false;
      error: string;
      /** The server did what was asked, but this browser is not signed in. */
      notKept?: true;
    };

/**
 * Keeps who is signed in (localStorage + redux), and answers their address. Whoever was not
 * asked whether it should be remembered leaves that as it was, for that same address.
 */
const keepSignedIn = (user: SignedInUser, remember?: boolean, typedEmail = "") => {
  const text = (value: unknown) =>
    typeof value === "string" && value.trim() ? value.trim() : null;
  const userId = user.id != null ? String(user.id) : "";
  const email = text(user.email) ?? typedEmail;
  const name = text(user.name);
  const region = text(user.region);
  const role = text(user.role);

  persistLoginSession({
    token: user.token,
    userId,
    email,
    region,
    role,
    remember: remember ?? getRememberedLoginEmail() === email,
  });
  store.dispatch(login({ email, name, region, role, userId }));
  return email;
};

/**
 * Sends something that signs a person in, and keeps who that is.
 * Input is already validated by the form; navigation is the caller's responsibility.
 */
async function signIn(
  path: string,
  body: { email?: string; token?: string; password: string },
  options: { remember?: boolean; failed: string; notKept: string },
): Promise<LoginRequestResult> {
  const result = await apiRequest<{ user?: SignedInUser }>(path, {
    method: "POST",
    body,
    fallbackError: options.failed,
  });
  if (!result.ok) return { ok: false, error: result.error };
  if (await sessionWasNotKept()) {
    return { ok: false, error: options.notKept, notKept: true };
  }

  const email = keepSignedIn(result.data.user ?? {}, options.remember, body.email);
  return { ok: true, email };
}

export const loginRequest = ({
  email,
  password,
  remember,
}: {
  email: string;
  password: string;
  remember: boolean;
}) =>
  signIn(
    "/auth/login",
    { email, password },
    {
      remember,
      failed: i18n.t("errors.loginFailed", { ns: "login" }),
      notKept: i18n.t("session.notKept", { ns: "common" }),
    },
  );

/** Sets a new password with the code from the link in the email. That signs in as well. */
export const resetPasswordRequest = (body: { token: string; password: string }) =>
  signIn("/auth/reset-password", body, {
    failed: i18n.t("reset.failed", { ns: "login" }),
    notKept: i18n.t("reset.notKept", { ns: "login" }),
  });

/** Keeps who came back from Google. The server has signed them in on the way. */
export async function finishGoogleSignIn(
  signal?: AbortSignal,
): Promise<LoginRequestResult & { hasPassword?: boolean }> {
  const result = await apiRequest<{ user?: SignedInUser & { _id?: string } }>("/profile", {
    signal,
    cache: "no-store",
    fallbackError: i18n.t("google.failed", { ns: "login" }),
  });
  if (!result.ok) {
    return result.status === 401
      ? { ok: false, error: i18n.t("session.notKept", { ns: "common" }), notKept: true }
      : { ok: false, error: result.error };
  }
  const user = result.data.user ?? {};
  // The token only says that somebody is signed in here, and is another one every time.
  const email = keepSignedIn({ ...user, id: user._id, token: String(Date.now()) });
  return { ok: true, email, hasPassword: user.hasPassword };
}

/** Asks for that email. The answer does not say whether there is such an account. */
export const requestResetLink = (email: string) =>
  apiRequest("/auth/forgot-password", {
    method: "POST",
    body: { email, language: i18n.resolvedLanguage },
    fallbackError: i18n.t("forgot.failed", { ns: "login" }),
  });
