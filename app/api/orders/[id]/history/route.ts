import { getDb } from "../../../../../lib/db";
import { findOrderHistory } from "../../../../../lib/order-history";
import { isOrderId } from "../../../../../lib/orders";
import { respond } from "../../../respond";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
  const { id } = await params;
  if (!isOrderId(id)) return respond({ error: "The order ID is not valid" }, 400);

  const events = await findOrderHistory(getDb(), id);
  return events
    ? respond({ events })
    : respond({ error: "This order does not exist" }, 404);
}
