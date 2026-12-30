import { dueDateFor, type Flag, flagFor } from "./calendar";
import type { PrismaClient } from "./generated/prisma/client";
import type { Service, Stage } from "./orders";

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
  heldFrom: true,
  receivedOn: true,
  neededBy: true,
} as const;

type ListColumns = {
  id: string;
  version: number;
  reference: string;
  service: string;
  stage: string;
  heldFrom: string | null;
  receivedOn: string;
  neededBy: string | null;
};

/** Due dates and flags are worked out on every read, so they never go stale. */
export function toListItem(row: ListColumns, today: string): OrderListItem {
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
    flag: flagFor(stage, dueDate, today),
  };
}

export async function listOrders(
  db: PrismaClient,
  today: string,
  filters: OrderFilters = {},
): Promise<OrderListItem[]> {
  const rows = await db.order.findMany({
    select: LIST_COLUMNS,
    where: filters.stage ? { stage: filters.stage } : {},
    orderBy: { reference: "asc" },
  });
  const orders = rows.map((row) => toListItem(row, today));
  return filters.flag
    ? orders.filter((order) => order.flag === filters.flag)
    : orders;
}
