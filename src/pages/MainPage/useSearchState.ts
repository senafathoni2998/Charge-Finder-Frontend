import { useCallback, useEffect, useMemo, useRef } from "react";
import { useLocation, useNavigation, useSearchParams } from "react-router";

import {
  parseSearchState,
  serializeSearchState,
  type MainPageSearchState,
} from "./searchState";

/**
 * The map page's search, backed by the URL rather than component state.
 *
 * Returns the current search and a function that changes part of it.
 *
 * Every update REPLACES the history entry instead of pushing one. Filters change
 * on every keystroke and every marker tap, so pushing would bury the page the
 * user actually came from under dozens of entries and make Back useless. The one
 * push that matters — opening a station — is a real navigation, and it leaves
 * this page's URL intact so returning restores the exact view.
 */
export const useMainPageSearchState = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const search = useMemo(() => parseSearchState(searchParams), [searchParams]);

  // The address as last requested, which can be a render ahead of `searchParams`.
  // Starting from the rendered one would undo a change made a moment earlier.
  const latestRef = useRef(searchParams);
  useEffect(() => {
    latestRef.current = searchParams;
  }, [searchParams]);

  // Changing the address calls off a page that is on its way, and writes to the wrong
  // page once that is there. The map reports a move after a moment, and finding out
  // where somebody is takes a while, so both can happen.
  const { pathname } = useLocation();
  const { location: next } = useNavigation();
  const leaving = next !== undefined && next.pathname !== pathname;
  const leftRef = useRef(false);
  useEffect(() => {
    leftRef.current = leaving;
    return () => {
      leftRef.current = true;
    };
  }, [leaving]);

  const updateSearch = useCallback(
    (patch: Partial<MainPageSearchState>) => {
      if (leftRef.current) return;
      latestRef.current = serializeSearchState({
        ...parseSearchState(latestRef.current),
        ...patch,
      });
      setSearchParams(latestRef.current, { replace: true });
    },
    [setSearchParams],
  );

  return [search, updateSearch] as const;
};
