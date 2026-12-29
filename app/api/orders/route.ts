import { getToday } from "../../../lib/business-date";
import { FLAGS } from "../../../lib/calendar";
import { getDb } from "../../../lib/db";
import { listOrders, type OrderListResponse } from "../../../lib/order-list";
import { STORED_STAGES } from "../../../lib/orders";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const stage = STORED_STAGES.find((value) => value === params.get("stage"));
  const flag = FLAGS.find((value) => value === params.get("flag"));

  if (params.has("stage") && !stage) {
    return badFilter("stage", STORED_STAGES);
  }
  if (params.has("flag") && !flag) {
    return badFilter("flag", FLAGS);
  }

  const today = getToday();
  const orders = await listOrders(getDb(), today, { stage, flag });
  const body: OrderListResponse = { today, orders };
  return Response.json(body, { headers: NO_STORE });
}

function badFilter(name: string, allowed: readonly string[]) {
  return Response.json(
    { error: `${name} must be one of ${allowed.join(", ")}` },
    { status: 400, headers: NO_STORE },
  );
}
