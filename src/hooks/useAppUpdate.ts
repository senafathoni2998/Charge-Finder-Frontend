import { useSyncExternalStore } from "react";

// Kept outside of React: the news can come before there is a page to say it on.
let isReady = false;
const listeners = new Set<() => void>();

const set = (value: boolean) => {
  isReady = value;
  listeners.forEach((listener) => listener());
};

/** There is a newer version of the app than the one on this page. */
export const updateReady = () => set(true);

/** Somebody knows, and goes on with this one for now. */
export const updateSeen = () => set(false);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useAppUpdate = () => useSyncExternalStore(subscribe, () => isReady);
