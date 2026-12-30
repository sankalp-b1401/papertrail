import { dueDateFor } from "./calendar";
import { normalizeEmail, type Service } from "./orders";
import { isRejected } from "./rejection";

/** The columns the rule reads. Name and email are compared, never returned. */
export const DUPLICATE_COLUMNS = {
  id: true,
  reference: true,
  customerName: true,
  email: true,
  service: true,
  receivedOn: true,
  stage: true,
  stageSince: true,
  holdReasonType: true,
} as const;

type Comparable = Record<Exclude<keyof typeof DUPLICATE_COLUMNS, "holdReasonType">, string> & {
  holdReasonType: string | null;
};

export type DuplicateOf = { id: string; reference: string };

/** Capitals and extra spaces make no difference. */
function matchKey({ service, email, customerName }: Comparable) {
  const name = customerName.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
  return JSON.stringify([service, normalizeEmail(email), name]);
}

function placedBefore(a: Comparable, b: Comparable) {
  return (
    a.receivedOn < b.receivedOn ||
    (a.receivedOn === b.receivedOn && a.reference < b.reference)
  );
}

/**
 * True if the earlier order still counted when the later one arrived. Delivering
 * it afterwards does not clear the later order, or staff would do the work twice.
 * A rejected order was never fulfilled, so ordering again is not a duplicate.
 */
function wasOpen(earlier: Comparable, receivedOn: string, today: string) {
  if (earlier.stage === "DELIVERED") return earlier.stageSince > receivedOn;
  // Import checks the service.
  return !isRejected(earlier, dueDateFor(earlier.receivedOn, earlier.service as Service), today);
}

/**
 * For each likely duplicate, the first matching order placed before it. This only
 * flags orders for staff to check. It never blocks or removes one.
 */
export function findDuplicates(orders: readonly Comparable[], today: string) {
  const groups = new Map<string, Comparable[]>();
  for (const order of orders) {
    const key = matchKey(order);
    const group = groups.get(key);
    if (group) group.push(order);
    else groups.set(key, [order]);
  }

  const duplicates = new Map<string, DuplicateOf>();
  for (const group of groups.values()) {
    group.sort((a, b) => (placedBefore(a, b) ? -1 : 1));
    group.forEach((order, index) => {
      const original = group.slice(0, index).find((earlier) => wasOpen(earlier, order.receivedOn, today));
      if (original) duplicates.set(order.id, { id: original.id, reference: original.reference });
    });
  }
  return duplicates;
}
