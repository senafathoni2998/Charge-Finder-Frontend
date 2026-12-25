/** Brings something into view, gliding there unless the person asked for less motion. */
export const bringIntoView = (element: HTMLElement | null) =>
  element?.scrollIntoView?.({
    block: "nearest",
    behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth",
  });
