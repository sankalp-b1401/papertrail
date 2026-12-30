import type { OrderDetails } from "../../../../lib/order-details";
import type { HistoryEvent } from "../../../../lib/order-history";
import { type Read, readJson } from "../../read-json";

export type OrderRead = Read<{ order: OrderDetails }>;
export type HistoryRead = Read<{ events: HistoryEvent[] }>;

type Pair = { order: OrderRead; history: HistoryRead };
/** inconsistent is true if the two still disagree after the second read. */
export type OrderResult = Pair & { inconsistent: boolean };

/**
 * One refresh cycle. The details and history are separate requests, so another
 * operator's change can land between them. If they disagree, both are read once
 * more, and never a third time. Only GET requests are sent.
 *
 * onFirstOrder reports the details early, for a page with nothing to show yet.
 * Returns null if the cycle was replaced by a newer one.
 */
export async function readOrder(
  url: string,
  signal: AbortSignal,
  onFirstOrder?: (order: OrderRead) => void,
): Promise<OrderResult | null> {
  async function readBoth(onOrder?: (order: OrderRead) => void): Promise<Pair> {
    const [order, history] = await Promise.all([
      readJson<{ order: OrderDetails }>(url, signal).then((read) => {
        if (!signal.aborted) onOrder?.(read);
        return read;
      }),
      readJson<{ events: HistoryEvent[] }>(`${url}/history`, signal),
    ]);
    return { order, history };
  }

  let pair = await readBoth(onFirstOrder);
  if (disagree(pair) && !signal.aborted) pair = await readBoth();
  return signal.aborted ? null : { ...pair, inconsistent: disagree(pair) };
}

/**
 * Each event takes the next lastEventSequence in the same write, so the newest
 * event must carry that number. The version cannot be used: it also counts
 * writes without an event. A failed read has nothing to compare.
 */
function disagree({ order, history }: Pair) {
  if (!order.data || !history.data) return false;
  return order.data.order.lastEventSequence !== (history.data.events[0]?.sequence ?? 0);
}
