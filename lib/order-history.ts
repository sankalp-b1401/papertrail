import type { PrismaClient } from "./generated/prisma/client";
import type { Move } from "./moves";
import type { HoldReasonType, Stage } from "./orders";

/** One saved change. Staff only, because it holds names and hold reasons. */
export type HistoryEvent = {
  /** Counts up from 1 within the order, so order ID + sequence is unique. */
  sequence: number;
  action: Move["action"];
  fromStage: Stage;
  toStage: Stage;
  actor: string;
  /** The real time of the change, as an ISO instant in UTC. */
  atUtc: string;
  /** Set for a hold or a rejection. It stays here after the order resumes. */
  reason: string | null;
  /** Null for a hold saved before types existed, and for every other change. */
  reasonType: HoldReasonType | null;
};

/** Newest change first. Null if the order does not exist, empty if unchanged. */
export async function findOrderHistory(
  db: PrismaClient,
  id: string,
): Promise<HistoryEvent[] | null> {
  const order = await db.order.findUnique({
    where: { id },
    select: { events: { omit: { orderId: true }, orderBy: { sequence: "desc" } } },
  });
  return (
    order?.events.map((event) => ({
      ...event,
      // changeOrder is the only writer and saves only these values.
      action: event.action as Move["action"],
      fromStage: event.fromStage as Stage,
      toStage: event.toStage as Stage,
      reasonType: event.reasonType as HoldReasonType | null,
      atUtc: event.atUtc.toISOString(),
    })) ?? null
  );
}
