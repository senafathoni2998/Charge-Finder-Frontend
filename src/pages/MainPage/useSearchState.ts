import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router";

import type { ConnectorType } from "../../models/model";
import {
  parseSearchState,
  serializeSearchState,
  type MainPageSearchState,
} from "./searchState";
import type { FilterStatus } from "./types";

type Updater<T> = T | ((previous: T) => T);

const resolve = <T,>(next: Updater<T>, previous: T): T =>
  typeof next === "function" ? (next as (p: T) => T)(previous) : next;

/**
 * The map page's filters, backed by the URL rather than component state.
 *
 * Setters keep the `useState` shape — including updater functions — so callers
 * read the same as before; only where the value lives has changed.
 *
 * Every update REPLACES the history entry instead of pushing one. Filters change
 * on every keystroke and every marker tap, so pushing would bury the page the
 * user actually came from under dozens of entries and make Back useless. The one
 * push that matters — opening a station — is a real navigation, and it leaves
 * this page's URL intact so returning restores the exact view.
 */
export const useMainPageSearchState = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const state = useMemo(
    () => parseSearchState(searchParams),
    [searchParams],
  );

  const update = useCallback(
    (patch: Partial<MainPageSearchState>) => {
      setSearchParams(
        (current) => serializeSearchState({ ...parseSearchState(current), ...patch }),
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const setQ = useCallback(
    (next: Updater<string>) => update({ q: resolve(next, state.q) }),
    [update, state.q],
  );

  const setStatus = useCallback(
    (next: Updater<FilterStatus>) =>
      update({ status: resolve(next, state.status) }),
    [update, state.status],
  );

  const setConnectorSet = useCallback(
    (next: Updater<Set<ConnectorType>>) =>
      update({ connectorSet: resolve(next, state.connectorSet) }),
    [update, state.connectorSet],
  );

  const setMinKW = useCallback(
    (next: Updater<number>) => update({ minKW: resolve(next, state.minKW) }),
    [update, state.minKW],
  );

  const setRadiusKm = useCallback(
    (next: Updater<number>) =>
      update({ radiusKm: resolve(next, state.radiusKm) }),
    [update, state.radiusKm],
  );

  const setSelectedId = useCallback(
    (next: Updater<string | null>) =>
      update({ selectedId: resolve(next, state.selectedId) }),
    [update, state.selectedId],
  );

  const clearFilters = useCallback(
    () => update({ q: "", status: "", connectorSet: new Set(), minKW: 0 }),
    [update],
  );

  return {
    ...state,
    setQ,
    setStatus,
    setConnectorSet,
    setMinKW,
    setRadiusKm,
    setSelectedId,
    clearFilters,
  };
};
