import type { PrismaClient } from "./generated/prisma/client";
import { normalizeEmail, normalizeReference, ON_HOLD, type Service, type STAGES } from "./orders";

/** Everything a customer may see. Add a field only if it is safe to publish. */
export type PublicStatus = {
  reference: string;
  service: Service;
  /** Never "on hold". A held order shows the stage it was held at. */
  stage: PublicStage;
  /** The calendar date of the last change, YYYY-MM-DD. */
  updatedOn: string;
  message: string;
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
 * A hold is internal, so nothing in the answer says that there is one.
 */
export async function findPublicStatus(
  db: PrismaClient,
  reference: string,
  email: string,
): Promise<PublicStatus | null> {
  const order = await db.order.findUnique({
    where: {
      reference: normalizeReference(reference),
      email: normalizeEmail(email),
    },
    select: { reference: true, service: true, stage: true, heldFrom: true, stageSince: true },
  });
  if (!order) return null;

  const stage = (order.stage === ON_HOLD ? order.heldFrom : order.stage) as PublicStage;
  const message = MESSAGES[stage];
  if (!message) throw new Error("An order has an unknown stage");
  return {
    reference: order.reference,
    // Import checks the value.
    service: order.service as Service,
    stage,
    updatedOn: order.stageSince,
    message,
  };
}
