import { DUPLICATE_COLUMNS, findDuplicates } from "./duplicates";
import type { PrismaClient } from "./generated/prisma/client";
import { LIST_COLUMNS, type OrderListItem, toListItem } from "./order-list";
import type { HoldReasonType } from "./orders";

/** Everything staff see about one order. Never send this to a customer. */
export type OrderDetails = OrderListItem & {
  customerName: string;
  email: string;
  stageSince: string;
  holdReason: string | null;
  /** Null for a hold saved before types existed. Treat it as internal. */
  holdReasonType: HoldReasonType | null;
  /** Set only when staff rejected the order. The customer sees it. */
  rejectReason: string | null;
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
      holdReason: true,
      rejectReason: true,
      lastEventSequence: true,
    },
  });
  if (!row) return null;

  // Emails are saved in lower case, so this finds every possible match.
  const candidates = await db.order.findMany({
    select: DUPLICATE_COLUMNS,
    where: { service: row.service, email: row.email },
  });
  return {
    ...toListItem(row, today, findDuplicates(candidates, today).get(row.id)),
    customerName: row.customerName,
    email: row.email,
    stageSince: row.stageSince,
    holdReason: row.holdReason,
    rejectReason: row.rejectReason,
    // Stage changes check the value.
    holdReasonType: row.holdReasonType as HoldReasonType | null,
    lastEventSequence: row.lastEventSequence,
  };
}
