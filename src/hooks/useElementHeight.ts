import { useCallback, useState } from "react";

/**
 * Measures an element and keeps the height up to date as its content changes.
 * Attach the returned ref to the element. The height is 0 while it is not shown.
 */
export function useElementHeight() {
  const [height, setHeight] = useState(0);

  const ref = useCallback((element: HTMLElement | null) => {
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setHeight(element.offsetHeight));
    observer.observe(element);
    return () => {
      observer.disconnect();
      setHeight(0);
    };
  }, []);

  return [ref, height] as const;
}
