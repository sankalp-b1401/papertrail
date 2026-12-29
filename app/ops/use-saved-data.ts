"use client";

import { useCallback, useEffect, useState } from "react";

type Loaded<T> = { url: string; attempt: number; status: number; data: T | null };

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
      let status = 0;
      let data: T | null = null;
      try {
        const response = await fetch(url, { signal: controller.signal });
        status = response.status;
        if (response.ok) data = await response.json();
      } catch {
        // Reported through "failed" below, unless this request was replaced.
      }
      if (!controller.signal.aborted) setLoaded({ url, attempt, status, data });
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
    notFound: !busy && (sameUrl?.status === 404 || sameUrl?.status === 400),
    refresh,
  };
}
