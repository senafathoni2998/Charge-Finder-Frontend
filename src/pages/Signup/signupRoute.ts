import store from "../../app/store";
import { apiRequest } from "../../api/client";
import { sessionWasNotKept } from "../../api/session";
import i18n from "../../i18n";
import { login, type SignedInUser } from "../../features/auth/authSlice";
import { persistLoginSession } from "../Login/loginStorage";

export type SignupRequestResult = { ok: true } | { ok: false; error: string };

/**
 * Performs the signup API call and the resulting session side-effects. Field
 * validation (email/password/confirm) is handled by the form via
 * zodResolver(signupFormSchema); navigation is the caller's responsibility.
 */
export async function signupRequest({
  name,
  region,
  email,
  password,
  remember,
  image,
}: {
  name: string;
  region: string;
  email: string;
  password: string;
  remember: boolean;
  image: File | null;
}): Promise<SignupRequestResult> {
  let body: FormData | Record<string, string> = { email, password, name, region };
  if (image) {
    body = new FormData();
    body.append("email", email);
    body.append("password", password);
    body.append("name", name);
    if (region) body.append("region", region);
    body.append("image", image);
  }

  const result = await apiRequest<{ user?: SignedInUser }>("/auth/signup", {
    method: "POST",
    body,
    fallbackError: i18n.t("auth.signupFailed", { ns: "api" }),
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
      : name || null;
  const userRegion =
    typeof user.region === "string" && user.region.trim()
      ? user.region.trim()
      : region || null;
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
