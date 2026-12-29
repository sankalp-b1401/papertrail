/** Normal stages, in the order an order moves through them. */
export const STAGES = [
  "RECEIVED",
  "DOCS_CHECKED",
  "SUBMITTED",
  "ISSUED",
  "DELIVERED",
] as const;

export const ON_HOLD = "ON_HOLD";

export const SERVICES = ["POLICE_CERT", "APOSTILLE", "FINGERPRINT"] as const;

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
