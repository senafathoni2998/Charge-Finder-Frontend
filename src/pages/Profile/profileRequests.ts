import { apiRequest } from "../../api/client";
import i18n from "../../i18n";

export type ProfileRequestResult = { ok: true } | { ok: false; error: string };

/**
 * Updates the profile. The server keeps a region that is left out. Field validation (name
 * required) is handled by the form via zodResolver(editProfileFormSchema), and
 * PhotoPicker hands over an image the server accepts.
 */
export async function updateProfileRequest({
  userId,
  name,
  region,
  image,
}: {
  userId: string;
  name: string;
  region?: string;
  image: File | null;
}): Promise<ProfileRequestResult> {
  if (!userId) {
    return { ok: false, error: i18n.t("session.userMissing", { ns: "api" }) };
  }

  const payload = new FormData();
  payload.append("userId", userId);
  payload.append("name", name);
  if (region !== undefined) payload.append("region", region);
  if (image) payload.append("image", image);

  const result = await apiRequest("/profile/update-profile", {
    method: "PATCH",
    body: payload,
    fallbackError: i18n.t("profile.updateFailed", { ns: "api" }),
  });
  return result.ok ? { ok: true } : { ok: false, error: result.error };
}

/** Changes the address to sign in with. Answers it the way the server keeps it. */
export async function changeEmailRequest(body: {
  email: string;
  currentPassword: string;
}): Promise<{ ok: true; email: string } | { ok: false; error: string }> {
  const result = await apiRequest<{ email?: string }>("/profile/update-email", {
    method: "PATCH",
    body,
    fallbackError: i18n.t("profile.emailUpdateFailed", { ns: "api" }),
  });
  return result.ok
    ? { ok: true, email: result.data?.email ?? body.email }
    : { ok: false, error: result.error };
}

/**
 * Changes the password. Field validation (presence, strength, match, different)
 * is handled by the form via zodResolver(changePasswordFormSchema).
 */
export async function changePasswordRequest({
  userId,
  currentPassword,
  newPassword,
}: {
  userId: string;
  currentPassword: string;
  newPassword: string;
}): Promise<ProfileRequestResult> {
  if (!userId) {
    return { ok: false, error: i18n.t("session.userMissing", { ns: "api" }) };
  }

  const result = await apiRequest("/profile/update-password", {
    method: "PATCH",
    body: { userId, currentPassword, newPassword },
    fallbackError: i18n.t("profile.passwordUpdateFailed", { ns: "api" }),
  });
  return result.ok ? { ok: true } : { ok: false, error: result.error };
}

/** Everything that the app keeps about this person, for them to take along. */
export async function ownDataRequest(): Promise<
  { ok: true; data: unknown } | { ok: false; error: string }
> {
  const failed = i18n.t("profile.copyFailed", { ns: "api" });
  const result = await apiRequest<{ account?: unknown }>("/profile/export", {
    // It can have a photo in it, and the history of years.
    timeoutMs: 60_000,
    fallbackError: failed,
  });
  if (!result.ok) return { ok: false, error: result.error };
  // They may delete the account next, so this has to be the real thing.
  return result.data?.account
    ? { ok: true, data: result.data }
    : { ok: false, error: failed };
}

/**
 * Deletes the account of this person, and what belongs to it. There is no way back. An
 * account without a password takes its address instead.
 */
export async function deleteAccountRequest(
  proof: { currentPassword: string } | { email: string },
): Promise<ProfileRequestResult> {
  const result = await apiRequest("/profile/delete-account", {
    method: "POST",
    body: proof,
    fallbackError: i18n.t("profile.deleteFailed", { ns: "api" }),
  });
  return result.ok ? { ok: true } : { ok: false, error: result.error };
}
