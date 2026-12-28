import { useCallback } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { safeNextPath } from "../utils/nextPath";

/** State for a link that starts a detour. Its address has to say `?next=` as well. */
export const DETOUR = { detour: true };

/**
 * A detour is a page that somebody has to pass first, such as signing in or adding a
 * car, and that brings them back to where they were.
 */
export function useDetour() {
  const navigate = useNavigate();
  const { pathname, search, hash } = useLocation();
  return (path: string) => {
    const next = encodeURIComponent(`${pathname}${search}${hash}`);
    navigate(`${path}?next=${next}`, { state: DETOUR });
  };
}

/** Ends a detour. Without one it goes to `elsewhere`. */
export function useDetourEnd(elsewhere = "/") {
  const navigate = useNavigate();
  const { state } = useLocation();
  const [searchParams] = useSearchParams();
  const next = searchParams.get("next");

  return useCallback(() => {
    // The page it started on is right behind this one. Going there as if it were a new
    // page would leave it in the history twice, with a Back that seems to do nothing.
    if (state?.detour) navigate(-1);
    else navigate(next ? safeNextPath(next) : elsewhere, { replace: true });
  }, [navigate, state, next, elsewhere]);
}
