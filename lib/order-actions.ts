import { dueDateFor } from "./calendar";
import { changeOrder, StaleOrderError } from "./change-order";
import type { PrismaClient } from "./generated/prisma/client";
import { allowedMoves, type Move } from "./moves";
import { HOLD_REASON_TYPES, type HoldReasonType, ON_HOLD, type Service } from "./orders";
import { isRejected } from "./rejection";

export type ActionRequest = {
  action: Move["action"];
  actor: string;
  expectedVersion: number;
  /** Set for a hold or a rejection. */
  reason: string | null;
  /** Set for a hold only. A rejection reason is always shown to the customer. */
  reasonType: HoldReasonType | null;
};

/** The request itself is malformed. */
export class InvalidActionError extends Error {}
export class OrderNotFoundError extends Error {}
/** The request is well formed, but the saved stage does not allow it. */
export class MoveNotAllowedError extends Error {}

const ACTIONS = ["advance", "hold", "resume", "reject"] as const;

function requiredText(value: unknown, field: string) {
  if (typeof value !== "string" || !value.trim()) {
    throw new InvalidActionError(`${field} is required`);
  }
  return value.trim();
}

/** Accepts exactly the agreed fields, so a caller cannot suggest a destination. */
export function parseActionRequest(body: unknown): ActionRequest {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new InvalidActionError("Send a JSON object");
  }
  const input = body as Record<string, unknown>;

  const action = ACTIONS.find((value) => value === input.action);
  if (!action) {
    throw new InvalidActionError(`action must be one of ${ACTIONS.join(", ")}`);
  }
  const allowed = ["action", "actor", "expectedVersion"];
  const needsReason = action === "hold" || action === "reject";
  if (needsReason) allowed.push("reason");
  if (action === "hold") allowed.push("reasonType");
  const unexpected = Object.keys(input).find((key) => !allowed.includes(key));
  if (unexpected !== undefined) {
    throw new InvalidActionError(`${unexpected} is not accepted for ${action}`);
  }

  const { expectedVersion } = input;
  if (
    typeof expectedVersion !== "number" ||
    !Number.isSafeInteger(expectedVersion) ||
    expectedVersion < 0
  ) {
    throw new InvalidActionError(
      "expectedVersion must be a whole number, 0 or higher",
    );
  }
  const reasonType = HOLD_REASON_TYPES.find((value) => value === input.reasonType) ?? null;
  // Never guessed, because a customer reason is shown to the customer.
  if (action === "hold" && !reasonType) {
    throw new InvalidActionError(`reasonType must be one of ${HOLD_REASON_TYPES.join(", ")}`);
  }
  return {
    action,
    actor: requiredText(input.actor, "actor"),
    expectedVersion,
    reason: needsReason ? requiredText(input.reason, "reason") : null,
    reasonType,
  };
}

/**
 * Works out the destination from the saved order and saves the change with its
 * event. changeOrder checks the version again inside the write, so an order that
 * changes after this read is still caught.
 */
export async function performAction(
  db: PrismaClient,
  orderId: string,
  { action, actor, expectedVersion, reason, reasonType }: ActionRequest,
  today: string,
) {
  const saved = await db.order.findUnique({
    where: { id: orderId },
    select: {
      service: true,
      receivedOn: true,
      stage: true,
      stageSince: true,
      heldFrom: true,
      holdReasonType: true,
      version: true,
    },
  });
  if (!saved) throw new OrderNotFoundError("This order does not exist");
  if (saved.version !== expectedVersion) throw new StaleOrderError();

  // Import checks the service.
  const dueDate = dueDateFor(saved.receivedOn, saved.service as Service);
  const rejected = isRejected(saved, dueDate, today);
  const move = allowedMoves(saved.stage, saved.heldFrom, rejected).find(
    (candidate) => candidate.action === action,
  );
  if (!move) {
    throw new MoveNotAllowedError(
      rejected
        ? "The order was rejected, so it can no longer change"
        : `The order's saved stage does not allow ${action}`,
    );
  }

  const holding = action === "hold";
  const rejecting = action === "reject";
  // A held order stopped at the stage it left, not at the hold.
  const stoppedAt = saved.stage === ON_HOLD ? saved.heldFrom : saved.stage;
  return changeOrder(db, {
    orderId,
    expectedVersion,
    next: {
      stage: move.toStage,
      stageSince: today,
      heldFrom: holding || rejecting ? stoppedAt : null,
      holdReason: holding ? reason : null,
      holdReasonType: holding ? reasonType : null,
      rejectReason: rejecting ? reason : null,
    },
    event: {
      action,
      fromStage: saved.stage,
      actor,
      atUtc: new Date(),
      reason,
      reasonType,
    },
  });
}
