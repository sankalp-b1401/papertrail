import { ON_HOLD, REJECTED } from "./orders";

type SavedHold = { stage: string; stageSince: string; holdReasonType: string | null };

/** The customer's hold ran out, or staff rejected the order. Either way it is final. */
export function isRejected(order: SavedHold, dueDate: string, today: string) {
  return order.stage === REJECTED || holdRanOut(order, dueDate, today);
}

/**
 * The customer had to clear the hold by the due date and did not. It is worked
 * out from the dates on every read, like Late, so nothing has to run at midnight.
 * An order that was already late when it was held is never rejected, because the
 * customer had no chance to act in time.
 */
export function holdRanOut(order: SavedHold, dueDate: string, today: string) {
  return (
    order.stage === ON_HOLD &&
    order.holdReasonType === "CUSTOMER" &&
    order.stageSince <= dueDate &&
    dueDate < today
  );
}

/** For a hold that ran out. The customer has all of the due date, so it is the day after. */
export function ranOutOn(dueDate: string) {
  const date = new Date(`${dueDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}
