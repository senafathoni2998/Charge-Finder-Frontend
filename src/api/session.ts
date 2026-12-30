import { apiRequest } from "./client";

export type SessionAnswer = {
  isLoggedIn: boolean;
  user?: { id?: string; role?: string } | null;
};

/**
 * Asks the server who is signed in on this browser. Null when it does not say: there is
 * no connection, or it cannot look it up right now.
 */
export const fetchSession = async (): Promise<SessionAnswer | null> => {
  const result = await apiRequest<Partial<SessionAnswer>>("/auth/session", {
    cache: "no-store",
  });
  return result.ok && typeof result.data?.isLoggedIn === "boolean"
    ? (result.data as SessionAnswer)
    : null;
};

/** Whether the server also lets people in through Google. Null when it does not say. */
export const canSignInWithGoogle = async (): Promise<boolean | null> => {
  const result = await apiRequest<{ google?: boolean }>("/auth/options");
  return result.ok ? result.data?.google === true : null;
};

/**
 * Whether this browser threw away the session that the server just gave it. Some do that
 * to every cookie of another site than the one in the address bar.
 */
export const sessionWasNotKept = async () =>
  (await fetchSession())?.isLoggedIn === false;
