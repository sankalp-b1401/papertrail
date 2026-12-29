import { ON_HOLD, STAGES, type Stage } from "./orders";

export type Move = {
  action: "advance" | "hold" | "resume";
  toStage: Stage;
};

/** The moves an order can make from its saved stage. Delivered has none. */
export function allowedMoves(stage: Stage, heldFrom: Stage | null): Move[] {
  if (stage === ON_HOLD) {
    return heldFrom ? [{ action: "resume", toStage: heldFrom }] : [];
  }
  const next = STAGES[STAGES.indexOf(stage) + 1];
  if (!next) return [];
  return [
    { action: "advance", toStage: next },
    { action: "hold", toStage: ON_HOLD },
  ];
}
