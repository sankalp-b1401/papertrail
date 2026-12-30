import { getToday } from "../../../lib/business-date";
import { getDb } from "../../../lib/db";
import { findPublicStatus, NO_MATCH } from "../../../lib/public-status";
import { respond } from "../respond";

/** A POST, so the reference and email stay out of addresses and server logs. */
export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const { reference, email, ...unexpected } = (body ?? {}) as Record<string, unknown>;
  // Checked before the lookup, so this answer never depends on a real order.
  if (!isFilledIn(reference) || !isFilledIn(email) || Object.keys(unexpected).length > 0) {
    return respond({ error: "Send only an order reference and an email address" }, 400);
  }

  try {
    const status = await findPublicStatus(getDb(), reference, email, getToday());
    return status ? respond(status) : respond({ error: NO_MATCH }, 404);
  } catch {
    // The error could quote the customer's details, so it is not logged.
    console.error("A customer status check failed");
    return respond({ error: "The status could not be checked" }, 500);
  }
}

// Also stops objects, which Prisma would read as search conditions.
function isFilledIn(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}
