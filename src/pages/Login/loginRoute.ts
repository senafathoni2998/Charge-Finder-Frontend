import store from "../../app/store";
import { apiRequest } from "../../api/client";
import { sessionWasNotKept } from "../../api/session";
import i18n from "../../i18n";
import { login, type SignedInUser } from "../../features/auth/authSlice";
import { persistLoginSession } from "./loginStorage";

export type LoginRequestResult = { ok: true } | { ok: false; error: string };

/**
 * Performs the login API call and the resulting session side-effects
 * (localStorage + redux). Input is already validated by the form via
 * zodResolver(loginSchema); navigation is the caller's responsibility.
 */
export async function loginRequest({
  email,
  password,
  remember,
}: {
  email: string;
  password: string;
  remember: boolean;
}): Promise<LoginRequestResult> {
  const result = await apiRequest<{ user?: SignedInUser }>("/auth/login", {
    method: "POST",
    body: { email, password },
    fallbackError: i18n.t("errors.loginFailed", { ns: "login" }),
  });
  if (!result.ok) return { ok: false, error: result.error };
  if (await sessionWasNotKept()) {
    return { ok: false, error: i18n.t("session.notKept", { ns: "common" }) };
  }

  const user = result.data.user ?? {};
  const userEmail =
    typeof user.email === "string" && user.email.trim()
      ? user.email.trim()
      : email;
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
    remember,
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

  return { ok: true };
}
