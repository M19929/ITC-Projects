import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "@/services/api";
import type { AsyncStatus } from "@/types";

export interface AsyncState<T> {
  data: T | undefined;
  error: string | null;
  status: AsyncStatus;
  isLoading: boolean;
  reload: () => void;
  setData: (updater: (prev: T | undefined) => T) => void;
}

/**
 * Runs an async loader whenever `deps` change, ignoring stale responses.
 * Loaders receive an AbortSignal so real fetches are cancelled on change/unmount.
 */
export function useAsync<T>(loader: (signal: AbortSignal) => Promise<T>, deps: unknown[]): AsyncState<T> {
  const [data, setDataState] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<AsyncStatus>("loading");
  const [tick, setTick] = useState(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    const controller = new AbortController();
    let live = true;
    setStatus("loading");
    setError(null);
    loaderRef
      .current(controller.signal)
      .then((d) => {
        if (!live) return;
        setDataState(d);
        setStatus("success");
      })
      .catch((e) => {
        if (!live) return;
        setError(errorMessage(e));
        setStatus("error");
      });
    return () => {
      live = false;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const setData = useCallback((updater: (prev: T | undefined) => T) => setDataState((p) => updater(p)), []);

  return { data, error, status, isLoading: status === "loading", reload, setData };
}
