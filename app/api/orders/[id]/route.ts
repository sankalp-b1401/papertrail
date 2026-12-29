import { getToday } from "../../../../lib/business-date";
import { getDb } from "../../../../lib/db";
import { findOrderDetails } from "../../../../lib/order-details";
import { isOrderId } from "../../../../lib/orders";
import { respond } from "../../respond";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
  const { id } = await params;
  if (!isOrderId(id)) return respond({ error: "The order ID is not valid" }, 400);

  const order = await findOrderDetails(getDb(), id, getToday());
  return order
    ? respond({ order })
    : respond({ error: "This order does not exist" }, 404);
}
