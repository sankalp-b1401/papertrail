import { HOLDABLE_STAGES, ON_HOLD, REJECTED, STAGES, type Stage } from "./orders";

export type Move = {
  action: "advance" | "hold" | "resume" | "reject";
  toStage: Stage;
};

/**
 * The moves an order can make from its saved stage. The page uses this to build
 * its menu and the server uses it to decide. Values come from the database as
 * plain text, so anything unexpected gives no moves instead of a wrong one.
 * A rejected order is final.
 */
export function allowedMoves(stage: string, heldFrom: string | null, rejected: boolean): Move[] {
  if (rejected) return [];
  if (stage === ON_HOLD) {
    const returnTo = HOLDABLE_STAGES.find((value) => value === heldFrom);
    if (!returnTo) return [];
    return [
      { action: "resume", toStage: returnTo },
      { action: "reject", toStage: REJECTED },
    ];
  }
  const index = HOLDABLE_STAGES.findIndex((value) => value === stage);
  if (index === -1) return [];
  return [
    { action: "advance", toStage: STAGES[index + 1] },
    { action: "hold", toStage: ON_HOLD },
    { action: "reject", toStage: REJECTED },
  ];
}
