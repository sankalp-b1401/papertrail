"use client";

import { useCallback, useEffect, useState } from "react";
import { type Read, readJson } from "./read-json";

type Loaded<T> = Read<T> & { url: string; attempt: number };

/**
 * Reads saved data and can read it again. While the same address is being
 * refreshed the previous data stays on screen, so nothing jumps after a change.
 */
export function useSavedData<T>(url: string) {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded<T> | null>(null);

  useEffect(() => {
    // Aborting on cleanup stops a slow, older answer replacing a newer one.
    const controller = new AbortController();
    async function load() {
      const read = await readJson<T>(url, controller.signal);
      if (!controller.signal.aborted) setLoaded({ url, attempt, ...read });
    }
    load();
    return () => controller.abort();
  }, [url, attempt]);

  const refresh = useCallback(() => setAttempt((value) => value + 1), []);
  const sameUrl = loaded?.url === url ? loaded : null;
  const busy = sameUrl?.attempt !== attempt;
  return {
    data: sameUrl?.data ?? null,
    busy,
    failed: !busy && !sameUrl?.data,
    refresh,
  };
}
