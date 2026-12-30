"use client";

import { useCallback, useEffect, useState } from "react";
import { type HistoryRead, type OrderRead, readOrder } from "./read-order";

type Shown = {
  url: string;
  attempt: number;
  /** False while only the early details of the first load are shown. */
  settled: boolean;
  order: OrderRead | null;
  history: HistoryRead | null;
  inconsistent: boolean;
};

/**
 * The details and history of one order, always from the same refresh cycle.
 * During a refresh the previous matching pair stays on screen, then both change
 * together. A null read is still loading.
 */
export function useOrder(id: string) {
  const url = `/api/orders/${encodeURIComponent(id)}`;
  const [attempt, setAttempt] = useState(0);
  const [shown, setShown] = useState<Shown | null>(null);

  useEffect(() => {
    // Aborting on cleanup stops a slow, older cycle replacing a newer one.
    const controller = new AbortController();
    const cycle = { url, attempt };
    async function run() {
      const result = await readOrder(url, controller.signal, (order) =>
        setShown((previous) =>
          keep(previous, url)?.order
            ? previous
            : { ...cycle, settled: false, order, history: null, inconsistent: false },
        ),
      );
      if (result) setShown({ ...cycle, settled: true, ...result });
    }
    run();
    return () => controller.abort();
  }, [url, attempt]);

  const refresh = useCallback(() => setAttempt((value) => value + 1), []);
  const current = shown?.url === url && shown.attempt === attempt ? shown : null;
  const visible = current ?? keep(shown, url);
  return {
    order: visible?.order ?? null,
    history: visible?.history ?? null,
    inconsistent: visible?.inconsistent ?? false,
    busy: !current?.settled,
    refresh,
  };
}

/** What may stay on screen during a refresh: good reads that do not disagree. */
function keep(shown: Shown | null, url: string) {
  if (shown?.url !== url || shown.inconsistent) return null;
  return {
    order: shown.order?.data ? shown.order : null,
    history: shown.history?.data ? shown.history : null,
    inconsistent: false,
  };
}
