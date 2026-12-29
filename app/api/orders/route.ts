import { getToday } from "../../../lib/business-date";
import { FLAGS } from "../../../lib/calendar";
import { getDb } from "../../../lib/db";
import { listOrders, type OrderListResponse } from "../../../lib/order-list";
import { STORED_STAGES } from "../../../lib/orders";
import { respond } from "../respond";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const stage = STORED_STAGES.find((value) => value === params.get("stage"));
  const flag = FLAGS.find((value) => value === params.get("flag"));

  for (const name of ["stage", "flag"]) {
    if (params.getAll(name).length > 1) {
      return respond({ error: `${name} must be given once` }, 400);
    }
  }
  if (params.has("stage") && !stage) {
    return badFilter("stage", STORED_STAGES);
  }
  if (params.has("flag") && !flag) {
    return badFilter("flag", FLAGS);
  }

  const today = getToday();
  const orders = await listOrders(getDb(), today, { stage, flag });
  const body: OrderListResponse = { today, orders };
  return respond(body);
}

function badFilter(name: string, allowed: readonly string[]) {
  return respond({ error: `${name} must be one of ${allowed.join(", ")}` }, 400);
}
