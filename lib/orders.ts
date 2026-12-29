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

export function normalizeReference(reference: string) {
  return reference.trim().toUpperCase();
}

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}
