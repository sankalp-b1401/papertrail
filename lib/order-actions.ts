import { changeOrder, StaleOrderError } from "./change-order";
import type { PrismaClient } from "./generated/prisma/client";
import { allowedMoves, type Move } from "./moves";
import { ON_HOLD } from "./orders";

export type ActionRequest = {
  action: Move["action"];
  actor: string;
  expectedVersion: number;
  /** Set for a hold only. */
  reason: string | null;
};

/** The request itself is malformed. */
export class InvalidActionError extends Error {}
export class OrderNotFoundError extends Error {}
/** The request is well formed, but the saved stage does not allow it. */
export class MoveNotAllowedError extends Error {}

const ACTIONS = ["advance", "hold", "resume"] as const;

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
  if (action === "hold") allowed.push("reason");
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
  return {
    action,
    actor: requiredText(input.actor, "actor"),
    expectedVersion,
    reason: action === "hold" ? requiredText(input.reason, "reason") : null,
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
  { action, actor, expectedVersion, reason }: ActionRequest,
  today: string,
) {
  const saved = await db.order.findUnique({
    where: { id: orderId },
    select: { stage: true, heldFrom: true, version: true },
  });
  if (!saved) throw new OrderNotFoundError("This order does not exist");
  if (saved.version !== expectedVersion) throw new StaleOrderError();

  const move = allowedMoves(saved.stage, saved.heldFrom).find(
    (candidate) => candidate.action === action,
  );
  if (!move) {
    throw new MoveNotAllowedError(
      `The order's saved stage does not allow ${action}`,
    );
  }

  const holding = move.toStage === ON_HOLD;
  return changeOrder(db, {
    orderId,
    expectedVersion,
    next: {
      stage: move.toStage,
      stageSince: today,
      heldFrom: holding ? saved.stage : null,
      holdReason: holding ? reason : null,
    },
    event: {
      action,
      fromStage: saved.stage,
      actor,
      atUtc: new Date(),
      reason,
    },
  });
}
