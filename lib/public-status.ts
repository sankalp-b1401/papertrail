import type { PrismaClient } from "./generated/prisma/client";
import { normalizeEmail, normalizeReference, type Stage } from "./orders";

/** Everything a customer may see. Add a field only if it is safe to publish. */
export type PublicStatus = { reference: string; message: string };

const MESSAGES: Record<Stage, string> = {
  RECEIVED: "We’ve received your order.",
  DOCS_CHECKED: "We’ve checked your documents.",
  SUBMITTED: "We’ve submitted your application.",
  ISSUED: "Your document has been issued.",
  DELIVERED: "Your document has been delivered.",
  // The reason is a staff note, so it is never shown here.
  ON_HOLD: "Your order is on hold. Please contact support for details.",
};

/** The same words whichever detail is wrong, so nobody can test for real ones. */
export const NO_MATCH =
  "We couldn’t find an order with those details. Check both fields and try again.";

/**
 * Finds an order only if the reference and email belong together. One query
 * checks both, so there is no separate "reference exists" answer to leak.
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
    select: { reference: true, stage: true },
  });
  if (!order) return null;

  const message = MESSAGES[order.stage as Stage];
  if (!message) throw new Error("An order has an unknown stage");
  return { reference: order.reference, message };
}
