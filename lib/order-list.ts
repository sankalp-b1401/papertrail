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
  dueDate: string;
  flag: Flag;
};

export type OrderListResponse = { today: string; orders: OrderListItem[] };

export type OrderFilters = { stage?: Stage; flag?: Flag };

/** Due dates and flags are worked out on every read, so they never go stale. */
export async function listOrders(
  db: PrismaClient,
  today: string,
  filters: OrderFilters = {},
): Promise<OrderListItem[]> {
  const rows = await db.order.findMany({
    select: {
      id: true,
      version: true,
      reference: true,
      service: true,
      stage: true,
      heldFrom: true,
      receivedOn: true,
    },
    where: filters.stage ? { stage: filters.stage } : {},
    orderBy: { reference: "asc" },
  });

  const orders = rows.map(({ receivedOn, ...row }) => {
    // The database stores plain text. Import and stage changes check the values.
    const service = row.service as Service;
    const stage = row.stage as Stage;
    const heldFrom = row.heldFrom as Stage | null;
    const dueDate = dueDateFor(receivedOn, service);
    const flag = flagFor(stage, dueDate, today);
    return { ...row, service, stage, heldFrom, dueDate, flag };
  });
  return filters.flag
    ? orders.filter((order) => order.flag === filters.flag)
    : orders;
}
