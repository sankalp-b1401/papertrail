import type { PrismaClient } from "./generated/prisma/client";
import { LIST_COLUMNS, type OrderListItem, toListItem } from "./order-list";

/** Everything staff see about one order. Never send this to a customer. */
export type OrderDetails = OrderListItem & {
  customerName: string;
  email: string;
  receivedOn: string;
  /** When the customer says they need it. It does not affect the due date. */
  neededBy: string | null;
  stageSince: string;
  holdReason: string | null;
  /** The number of the newest history event, or 0 if there is none. */
  lastEventSequence: number;
};

export async function findOrderDetails(
  db: PrismaClient,
  id: string,
  today: string,
): Promise<OrderDetails | null> {
  const row = await db.order.findUnique({
    where: { id },
    select: {
      ...LIST_COLUMNS,
      customerName: true,
      email: true,
      neededBy: true,
      stageSince: true,
      holdReason: true,
      lastEventSequence: true,
    },
  });
  return (
    row && {
      ...toListItem(row, today),
      customerName: row.customerName,
      email: row.email,
      receivedOn: row.receivedOn,
      neededBy: row.neededBy,
      stageSince: row.stageSince,
      holdReason: row.holdReason,
      lastEventSequence: row.lastEventSequence,
    }
  );
}
