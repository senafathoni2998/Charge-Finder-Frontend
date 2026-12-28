import { useCallback, useEffect, useState } from "react";

/**
 * Asks for something when a component opens, and again on `reload`.
 *
 * `result` is null while there is nothing to show yet. `request` has to be stable:
 * a new function asks again.
 */
export function useRequest<T extends { ok: boolean }>(
  request: (signal?: AbortSignal) => Promise<T>,
) {
  const [result, setResult] = useState<T | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void request(controller.signal).then((answer) => {
      if (!controller.signal.aborted) setResult(answer);
    });
    return () => controller.abort();
  }, [request]);

  const reload = useCallback(async () => {
    // A failure makes way for the wait. What was loaded stays on screen.
    setResult((previous) => (previous?.ok ? previous : null));
    setResult(await request());
  }, [request]);

  return { result, reload };
}
