import { Prisma, type PrismaClient } from "./generated/prisma/client";
import { isOrderId } from "./orders";

export type OrderChange = {
  orderId: string;
  /** The version the caller last read. */
  expectedVersion: number;
  /** The order's state after the change. */
  next: {
    stage: string;
    stageSince: string;
    heldFrom: string | null;
    holdReason: string | null;
    holdReasonType: string | null;
    rejectReason: string | null;
  };
  event: {
    action: string;
    fromStage: string;
    actor: string;
    atUtc: Date;
    reason: string | null;
    reasonType: string | null;
  };
};

/** No order has this id at the expected version. Nothing was written. */
export class StaleOrderError extends Error {
  constructor() {
    super("The order has changed since it was loaded");
    this.name = "StaleOrderError";
  }
}

/** The caller passed a missing or malformed value. Nothing was written. */
export class InvalidOrderChangeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidOrderChangeError";
  }
}

/**
 * Prisma ignores undefined values. In a filter that would match other orders or
 * skip the version check, and in the new state it would keep the old value.
 * Types cannot stop that at runtime, so it is checked here.
 */
function assertUsable({ orderId, expectedVersion, next }: OrderChange) {
  if (!isOrderId(orderId)) {
    throw new InvalidOrderChangeError("orderId must be a UUIDv4");
  }
  if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0) {
    throw new InvalidOrderChangeError(
      "expectedVersion must be a whole number, 0 or higher",
    );
  }
  const fields = ["stage", "stageSince", "heldFrom", "holdReason", "holdReasonType", "rejectReason"] as const;
  for (const field of fields) {
    if (next[field] === undefined) {
      throw new InvalidOrderChangeError(`next.${field} is missing`);
    }
  }
}

/**
 * The only way to change an order's stage. It saves the new state and its
 * history event together, or neither. Callers check the transition rules first.
 */
export async function changeOrder(
  db: PrismaClient,
  change: OrderChange,
) {
  assertUsable(change);
  const { orderId, expectedVersion, next, event } = change;

  return db.$transaction(async (tx) => {
    // Checking the version inside the update lets only one of two competing
    // requests match. The database returns the new number, so nothing guesses it.
    // Fields are listed one by one so that no caller can set a number.
    const order = await tx.order
      .update({
        where: { id: orderId, version: expectedVersion },
        data: {
          stage: next.stage,
          stageSince: next.stageSince,
          heldFrom: next.heldFrom,
          holdReason: next.holdReason,
          holdReasonType: next.holdReasonType,
          rejectReason: next.rejectReason,
          version: { increment: 1 },
          lastEventSequence: { increment: 1 },
        },
      })
      .catch((error: unknown) => {
        // P2025: no order has this id and version.
        const noMatch =
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2025";
        throw noMatch ? new StaleOrderError() : error;
      });

    const savedEvent = await tx.orderEvent.create({
      data: {
        orderId: order.id,
        sequence: order.lastEventSequence,
        action: event.action,
        fromStage: event.fromStage,
        toStage: next.stage,
        actor: event.actor,
        atUtc: event.atUtc,
        reason: event.reason,
        reasonType: event.reasonType,
      },
    });
    return { order, event: savedEvent };
  });
}
