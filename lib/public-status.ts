import { dueDateFor } from "./calendar";
import type { PrismaClient } from "./generated/prisma/client";
import { normalizeEmail, normalizeReference, ON_HOLD, REJECTED, type Service, type STAGES } from "./orders";
import { holdRanOut, ranOutOn } from "./rejection";

/** Everything a customer may see. Add a field only if it is safe to publish. */
export type PublicStatus = {
  reference: string;
  service: Service;
  /** A held or rejected order shows the stage it stopped at. */
  stage: PublicStage;
  /** The calendar date of the last change, YYYY-MM-DD. */
  updatedOn: string;
  message: string;
  /**
   * A rejection, or a hold that the customer has to clear. It is left out completely for
   * an internal hold, so that answer looks the same as for an order with no hold.
   */
  problem?: PublicProblem;
};

export type PublicProblem = {
  reason: string;
  /** Null if staff rejected the order, or it was already late when it was put on hold. */
  fixBy: string | null;
  /** The order is closed and cannot continue. */
  rejected: boolean;
};

export type PublicStage = (typeof STAGES)[number];

const MESSAGES: Record<PublicStage, string> = {
  RECEIVED: "We’ve received your order.",
  DOCS_CHECKED: "We’ve checked your documents.",
  SUBMITTED: "We’ve submitted your application.",
  ISSUED: "Your document has been issued.",
  DELIVERED: "Your document has been delivered.",
};

/** The same words whichever detail is wrong, so nobody can test for real ones. */
export const NO_MATCH =
  "We couldn’t find an order with those details. Check both fields and try again.";

/**
 * Finds an order only if the reference and email belong together. One query
 * checks both, so there is no separate "reference exists" answer to leak.
 * Nothing in the answer says that there is an internal hold.
 */
export async function findPublicStatus(
  db: PrismaClient,
  reference: string,
  email: string,
  today: string,
): Promise<PublicStatus | null> {
  const order = await db.order.findUnique({
    where: {
      reference: normalizeReference(reference),
      email: normalizeEmail(email),
    },
    select: {
      reference: true,
      service: true,
      stage: true,
      heldFrom: true,
      holdReason: true,
      holdReasonType: true,
      rejectReason: true,
      receivedOn: true,
      stageSince: true,
    },
  });
  if (!order) return null;

  const stopped = order.stage === ON_HOLD || order.stage === REJECTED;
  const stage = (stopped ? order.heldFrom : order.stage) as PublicStage;
  const message = MESSAGES[stage];
  if (!message) throw new Error("An order has an unknown stage");
  // Import checks the value.
  const service = order.service as Service;
  const status = { reference: order.reference, service, stage, updatedOn: order.stageSince, message };
  if (order.stage === REJECTED) {
    if (!order.rejectReason) throw new Error("A rejected order has no reason");
    return {
      ...status,
      message: "Your order was rejected and won’t go any further.",
      problem: { reason: order.rejectReason, fixBy: null, rejected: true },
    };
  }
  if (order.stage !== ON_HOLD || order.holdReasonType !== "CUSTOMER" || !order.holdReason) return status;

  const dueDate = dueDateFor(order.receivedOn, service);
  const rejected = holdRanOut(order, dueDate, today);
  return {
    ...status,
    updatedOn: rejected ? ranOutOn(dueDate) : order.stageSince,
    message: rejected
      ? "Your order was rejected because the problem below wasn’t fixed in time."
      : "Your order is on hold. We need something from you before we can continue.",
    problem: { reason: order.holdReason, fixBy: order.stageSince <= dueDate ? dueDate : null, rejected },
  };
}
