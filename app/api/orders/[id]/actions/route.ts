import { getToday } from "../../../../../lib/business-date";
import {
  InvalidOrderChangeError,
  StaleOrderError,
} from "../../../../../lib/change-order";
import { getDb } from "../../../../../lib/db";
import {
  InvalidActionError,
  MoveNotAllowedError,
  OrderNotFoundError,
  parseActionRequest,
  performAction,
} from "../../../../../lib/order-actions";
import { isOrderId } from "../../../../../lib/orders";
import { respond } from "../../../respond";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    if (!isOrderId(id)) throw new InvalidActionError("The order ID is not valid");
    const body = await request.json().catch(() => {
      throw new InvalidActionError("The request is not valid JSON");
    });
    const action = parseActionRequest(body);

    const { order } = await performAction(getDb(), id, action, getToday());
    return respond({
      order: {
        id: order.id,
        version: order.version,
        reference: order.reference,
        stage: order.stage,
      },
    });
  } catch (error) {
    const status = statusFor(error);
    if (status) return respond({ error: (error as Error).message }, status);
    console.error("A stage change failed", error);
    return respond({ error: "The change could not be saved" }, 500);
  }
}

function statusFor(error: unknown) {
  if (error instanceof InvalidActionError) return 400;
  if (error instanceof InvalidOrderChangeError) return 400;
  if (error instanceof OrderNotFoundError) return 404;
  if (error instanceof StaleOrderError) return 409;
  if (error instanceof MoveNotAllowedError) return 409;
  return null;
}
