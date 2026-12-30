/** Normal stages, in the order an order moves through them. */
export const STAGES = [
  "RECEIVED",
  "DOCS_CHECKED",
  "SUBMITTED",
  "ISSUED",
  "DELIVERED",
] as const;

export const ON_HOLD = "ON_HOLD";

/**
 * Rejected by staff. An order whose customer hold ran out keeps the saved stage
 * ON_HOLD, so use isRejected() or the REJECTED flag to find both kinds.
 */
export const REJECTED = "REJECTED";

/** An order can go on hold from any normal stage except Delivered. */
export const HOLDABLE_STAGES = STAGES.slice(0, -1);

/** Every value the stage column can hold. */
export const STORED_STAGES = [...STAGES, ON_HOLD, REJECTED] as const;
export type Stage = (typeof STORED_STAGES)[number];

/**
 * Who a hold reason is for. Only a CUSTOMER reason may ever be shown to the
 * customer. A hold without a type counts as internal.
 */
export const HOLD_REASON_TYPES = ["INTERNAL", "CUSTOMER"] as const;
export type HoldReasonType = (typeof HOLD_REASON_TYPES)[number];

export const SERVICES = ["POLICE_CERT", "APOSTILLE", "FINGERPRINT"] as const;
export type Service = (typeof SERVICES)[number];

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** Order ids are stored in lower case, so only that spelling is valid. */
export function isOrderId(value: unknown): value is string {
  return typeof value === "string" && UUID_V4.test(value);
}

export function normalizeReference(reference: string) {
  return reference.trim().toUpperCase();
}

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}
