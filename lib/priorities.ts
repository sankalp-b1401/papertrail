import type { OrderListItem } from "./order-list";
import { ON_HOLD } from "./orders";

type Ranked = Pick<OrderListItem, "reference" | "stage" | "flag" | "receivedOn" | "dueDate" | "neededBy">;

/** In the order to work in. The flow chart in app/ops/priority-help.tsx shows the same five. */
export const PRIORITIES = ["TODAY", "OVERDUE", "COMING_UP", "ON_HOLD", "CLOSED"] as const;
export type Priority = (typeof PRIORITIES)[number];

/** The customer's date can bring an order forward but never push it back. */
export function deadlineOf({ dueDate, neededBy }: Pick<Ranked, "dueDate" | "neededBy">) {
  return neededBy && neededBy < dueDate ? neededBy : dueDate;
}

/** Today comes before overdue, because a deadline that falls today can still be met. */
export function priorityOf(order: Pick<Ranked, "stage" | "flag" | "dueDate" | "neededBy">, today: string): Priority {
  if (order.stage === "DELIVERED" || order.flag === "REJECTED") return "CLOSED";
  // Nobody can move it until the hold is cleared.
  if (order.stage === ON_HOLD) return "ON_HOLD";
  const deadline = deadlineOf(order);
  if (deadline === today) return "TODAY";
  // YYYY-MM-DD text sorts in date order.
  return deadline < today ? "OVERDUE" : "COMING_UP";
}

/** By priority, then the earliest deadline, then the order received first. */
export function sortByPriority<T extends Ranked>(orders: readonly T[], today: string): T[] {
  const rank = (order: T) => PRIORITIES.indexOf(priorityOf(order, today));
  return [...orders].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      deadlineOf(a).localeCompare(deadlineOf(b)) ||
      a.receivedOn.localeCompare(b.receivedOn) ||
      a.reference.localeCompare(b.reference),
  );
}
