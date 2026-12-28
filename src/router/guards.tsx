import { useEffect } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { useAppSelector } from "../app/hooks";
import { useDetourEnd } from "../hooks/useDetour";

const LOGOUT_KEY = "cf_logout_redirect";

/** Whether the person has just signed out here. Only says so once. */
const hasJustSignedOut = (): boolean => {
  try {
    const told = window.sessionStorage.getItem(LOGOUT_KEY);
    window.sessionStorage.removeItem(LOGOUT_KEY);
    return Boolean(told);
  } catch {
    return false;
  }
};

export function RequireAuth() {
  const isAuthenticated = useAppSelector(
    (state) => state.auth.isAuthenticated
  );
  const location = useLocation();

  if (!isAuthenticated) {
    if (hasJustSignedOut()) return <Navigate to="/" replace />;
    const next = encodeURIComponent(
      `${location.pathname}${location.search}${location.hash}`
    );
    return <Navigate to={`/login?next=${next}`} replace />;
  }

  return <Outlet />;
}

/** Around signing in and signing up. Takes people on as soon as they are signed in. */
export function RedirectIfAuth() {
  const isAuthenticated = useAppSelector(
    (state) => state.auth.isAuthenticated
  );
  const goOn = useDetourEnd();

  useEffect(() => {
    if (isAuthenticated) goOn();
  }, [isAuthenticated, goOn]);

  return isAuthenticated ? null : <Outlet />;
}

export function RequireAdmin() {
  const role = useAppSelector((state) => state.auth.role);
  const isAdmin = role === "admin";

  if (!isAdmin) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}
