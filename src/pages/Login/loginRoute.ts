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
 * Sends something that signs a person in, and keeps who that is (localStorage + redux).
 * Input is already validated by the form; navigation is the caller's responsibility.
 */
async function signIn(
  path: string,
  body: { email?: string; token?: string; password: string },
  options: { remember: boolean; failed: string; notKept: string },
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

  const user = result.data.user ?? {};
  const userEmail =
    typeof user.email === "string" && user.email.trim()
      ? user.email.trim()
      : (body.email ?? "");
  const userName =
    typeof user.name === "string" && user.name.trim()
      ? user.name.trim()
      : null;
  const userRegion =
    typeof user.region === "string" && user.region.trim()
      ? user.region.trim()
      : null;
  const userRole =
    typeof user.role === "string" && user.role.trim()
      ? user.role.trim()
      : null;
  const userId =
    typeof user.id === "string"
      ? user.id
      : user.id != null
      ? String(user.id)
      : "";

  persistLoginSession({
    token: user.token,
    userId,
    email: userEmail,
    region: userRegion,
    role: userRole,
    remember: options.remember,
  });

  store.dispatch(
    login({
      email: userEmail,
      name: userName,
      region: userRegion,
      role: userRole,
      userId: userId,
    })
  );

  return { ok: true, email: userEmail };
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
    // As it was decided when they last signed in here.
    remember: Boolean(getRememberedLoginEmail()),
    failed: i18n.t("reset.failed", { ns: "login" }),
    notKept: i18n.t("reset.notKept", { ns: "login" }),
  });

/** Asks for that email. The answer does not say whether there is such an account. */
export const requestResetLink = (email: string) =>
  apiRequest("/auth/forgot-password", {
    method: "POST",
    body: { email, language: i18n.resolvedLanguage },
    fallbackError: i18n.t("forgot.failed", { ns: "login" }),
  });
