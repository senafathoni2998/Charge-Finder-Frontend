import { whenRefused } from "../api/client";
import { serverMessage } from "../api/messages";
import { fetchSession } from "../api/session";
import store from "../app/store";
import {
  login,
  sessionEnded,
  storedAuth,
  updateProfile,
} from "../features/auth/authSlice";
import i18n from "../i18n";
import {
  AUTH_ID_KEY,
  clearAuthStorage,
  persistProfileToStorage,
  readStoredAuthToken,
  readStoredUserId,
} from "../pages/Profile/profileStorage";
import { turnOffPush } from "./push";

/**
 * Who is signed in right now. Somebody can sign in while the server is looking it up, here
 * or on another tab, and then its answer is about the session before that.
 */
const presentSession = async () => {
  let token: string | null;
  let answer: Awaited<ReturnType<typeof fetchSession>>;
  do {
    token = readStoredAuthToken();
    answer = await fetchSession();
  } while (readStoredAuthToken() !== token);
  return answer;
};

const check = async () => {
  const answer = await presentSession();
  const { auth } = store.getState();
  // Signed out here in the meantime.
  if (!auth.isAuthenticated) return;

  if (answer?.isLoggedIn && answer.user?.id === auth.userId) {
    const role = answer.user?.role ?? null;
    if (role !== auth.role) {
      const { name, region } = auth;
      store.dispatch(updateProfile({ name, region, role }));
      persistProfileToStorage(name, region, role);
    }
    return;
  }

  // Another tab can have signed in as somebody else. What the browser remembers is theirs
  // by now, and so is everything that this tab would ask for.
  const remembered = readStoredUserId();
  const isTheirs = remembered !== null && remembered !== auth.userId;
  // Not knowing is not the same as being signed out.
  if (!answer && !isTheirs) return;

  if (!isTheirs) {
    clearAuthStorage({ setLogoutRedirect: false });
    void turnOffPush();
  }
  store.dispatch(
    sessionEnded(
      serverMessage(answer, i18n.t("session.expired", { ns: "common" })),
    ),
  );
};

/** Signs in here as well when somebody did so on another tab. */
const joinIn = async () => {
  const answer = await presentSession();
  const { userId, email, name, region } = storedAuth();
  if (
    store.getState().auth.isAuthenticated ||
    !answer?.isLoggedIn ||
    !userId ||
    answer.user?.id !== userId
  ) {
    return;
  }
  store.dispatch(
    login({ userId, email: email ?? "", name, region, role: answer.user.role }),
  );
};

let checking: Promise<void> | null = null;

/**
 * Asks the server whether the person who is signed in here still is, and signs them out
 * here when they are not.
 *
 * The browser remembers who signed in, but the session can end without it: after a day,
 * after a password change somewhere else, or because the account was suspended.
 */
export const checkSession = (): Promise<void> => {
  if (!store.getState().auth.isAuthenticated) return Promise.resolve();
  checking ??= check().finally(() => {
    checking = null;
  });
  return checking;
};

/**
 * From now on, notices by itself when somebody is no longer signed in, or is again: now,
 * and whenever something suggests it.
 */
export const watchSession = () => {
  // Only suggests it. It can also be about something that belongs to somebody else.
  whenRefused(() => void checkSession());

  // The tabs of a browser share one session. Signing in on one of them as somebody else
  // makes everything that the others send count for that person.
  const onStorage = ({ key }: StorageEvent) => {
    if (key !== AUTH_ID_KEY && key !== null) return;
    void (store.getState().auth.isAuthenticated ? checkSession() : joinIn());
  };
  window.addEventListener("storage", onStorage);

  void checkSession();
  return () => {
    whenRefused(undefined);
    window.removeEventListener("storage", onStorage);
  };
};
