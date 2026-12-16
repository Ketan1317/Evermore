import { useEffect, useState } from "react";
import { apiRequest } from "../api/client";

export function useResource<T>(path: string | null, refresh = 0, pollMs = 0) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ path: string; attempt: number; data?: T; error?: string }>();
  const current = state?.path === path && state.attempt === attempt ? state : undefined;

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    let inFlight = false;
    async function load() {
      if (!path || inFlight || controller.signal.aborted) return;
      inFlight = true;
      try {
        const data = await apiRequest<T>(path, { signal: controller.signal });
        if (!controller.signal.aborted) setState({ path, attempt, data });
      } catch (error) {
        if (!controller.signal.aborted) {
          setState(previous => ({
            path, attempt, data: previous?.path === path ? previous.data : undefined,
            error: error instanceof Error ? error.message : "Could not load this information.",
          }));
        }
      } finally {
        inFlight = false;
      }
    }
    void load();
    const timer = pollMs ? window.setInterval(() => void load(), pollMs) : undefined;
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [path, attempt, refresh, pollMs]);

  return {
    data: current?.data,
    error: current?.error,
    loading: Boolean(path && !current),
    retry: () => setAttempt(value => value + 1),
  };
}

