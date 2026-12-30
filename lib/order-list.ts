import { dueDateFor, type Flag, flagFor } from "./calendar";
import { DUPLICATE_COLUMNS, type DuplicateOf, findDuplicates } from "./duplicates";
import type { PrismaClient } from "./generated/prisma/client";
import { REJECTED, type Service, type Stage } from "./orders";
import { isRejected } from "./rejection";

/** One row of the staff list. It has no customer details or hold reason. */
export type OrderListItem = {
  id: string;
  version: number;
  reference: string;
  service: Service;
  stage: Stage;
  heldFrom: Stage | null;
  receivedOn: string;
  dueDate: string;
  /** When the customer says they need it. It does not affect the due date. */
  neededBy: string | null;
  flag: Flag;
  /** An earlier order that this one seems to repeat. */
  duplicateOf: DuplicateOf | null;
};

export type OrderListResponse = { today: string; orders: OrderListItem[] };

export type OrderFilters = { stage?: Stage; flag?: Flag };

/** The columns a list row is built from. */
export const LIST_COLUMNS = {
  id: true,
  version: true,
  reference: true,
  service: true,
  stage: true,
  stageSince: true,
  heldFrom: true,
  holdReasonType: true,
  receivedOn: true,
  neededBy: true,
} as const;

type ListColumns = {
  id: string;
  version: number;
  reference: string;
  service: string;
  stage: string;
  stageSince: string;
  heldFrom: string | null;
  holdReasonType: string | null;
  receivedOn: string;
  neededBy: string | null;
};

/** Due dates and flags are worked out on every read, so they never go stale. */
export function toListItem(
  row: ListColumns,
  today: string,
  duplicateOf: DuplicateOf | null = null,
): OrderListItem {
  // The database stores plain text. Import and stage changes check the values.
  const service = row.service as Service;
  const stage = row.stage as Stage;
  const dueDate = dueDateFor(row.receivedOn, service);
  return {
    id: row.id,
    version: row.version,
    reference: row.reference,
    service,
    stage,
    heldFrom: row.heldFrom as Stage | null,
    receivedOn: row.receivedOn,
    dueDate,
    neededBy: row.neededBy,
    flag: isRejected(row, dueDate, today) ? "REJECTED" : flagFor(stage, dueDate, today),
    duplicateOf,
  };
}

/**
 * Rejected finds both kinds. A hold that ran out is still saved as on hold, but
 * it is no longer waiting, so On hold leaves it out.
 */
export function isAtStage({ stage, flag }: Pick<OrderListItem, "stage" | "flag">, wanted: Stage) {
  return (flag === "REJECTED" ? REJECTED : stage) === wanted;
}

export async function listOrders(
  db: PrismaClient,
  today: string,
  filters: OrderFilters = {},
): Promise<OrderListItem[]> {
  const rows = await db.order.findMany({
    select: { ...LIST_COLUMNS, ...DUPLICATE_COLUMNS },
    orderBy: { reference: "asc" },
  });
  // Every order is compared before filtering, or a filter could hide the original.
  const duplicates = findDuplicates(rows, today);
  const orders = rows.map((row) => toListItem(row, today, duplicates.get(row.id)));
  return orders.filter(
    (order) =>
      (!filters.stage || isAtStage(order, filters.stage)) &&
      (!filters.flag || order.flag === filters.flag),
  );
}
