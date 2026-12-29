import type { PrismaClient } from "./generated/prisma/client";
import {
  normalizeEmail,
  normalizeReference,
  ON_HOLD,
  SERVICES,
  STAGES,
} from "./orders";

export type SeedRow = {
  reference: string;
  customerName: string;
  email: string;
  service: string;
  receivedOn: string;
  stage: string;
  stageSince: string;
  neededBy: string | null;
  heldFrom: string | null;
  holdReason: string | null;
};

const ALL_STAGES: readonly string[] = [...STAGES, ON_HOLD];
// An order can be put on hold from any normal stage except Delivered.
const HOLDABLE_STAGES: readonly string[] = STAGES.slice(0, -1);

function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  // The round trip rejects dates such as 2027-02-30.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function parseRow(input: unknown, position: number): SeedRow {
  if (typeof input !== "object" || input === null) {
    throw new Error(`Row ${position}: expected an object`);
  }
  const row = input as Record<string, unknown>;
  const label =
    typeof row.reference === "string" && row.reference.trim()
      ? normalizeReference(row.reference)
      : `Row ${position}`;

  function fail(field: string, problem: string): never {
    throw new Error(
      `${label}: ${field} ${problem} (got ${JSON.stringify(row[field])})`,
    );
  }
  function text(field: string) {
    const value = row[field];
    if (typeof value !== "string" || !value.trim()) {
      return fail(field, "must be non-empty text");
    }
    return value.trim();
  }
  function optionalText(field: string) {
    return row[field] === null ? null : text(field);
  }
  function oneOf(field: string, allowed: readonly string[]) {
    const value = text(field);
    return allowed.includes(value)
      ? value
      : fail(field, `must be one of ${allowed.join(", ")}`);
  }
  function date(field: string) {
    const value = text(field);
    return isCalendarDate(value)
      ? value
      : fail(field, "must be a real YYYY-MM-DD date");
  }

  const stage = oneOf("stage", ALL_STAGES);
  const held = stage === ON_HOLD;
  if (!held && row.heldFrom !== null) {
    fail("heldFrom", "must be null unless the order is on hold");
  }
  if (!held && row.holdReason !== null) {
    fail("holdReason", "must be null unless the order is on hold");
  }

  return {
    reference: normalizeReference(text("reference")),
    customerName: text("customerName"),
    email: normalizeEmail(text("email")),
    service: oneOf("service", SERVICES),
    receivedOn: date("receivedOn"),
    stage,
    stageSince: date("stageSince"),
    neededBy: row.neededBy === null ? null : date("neededBy"),
    heldFrom: held ? oneOf("heldFrom", HOLDABLE_STAGES) : null,
    // A held order may arrive without a reason, as PT-1009 does. Keep the gap.
    holdReason: optionalText("holdReason"),
  };
}

/** Checks the whole file before anything is written. */
export function parseSeedRows(input: unknown): SeedRow[] {
  if (!Array.isArray(input)) throw new Error("Expected an array of orders");
  const rows = input.map((row, index) => parseRow(row, index + 1));

  const seen = new Set<string>();
  for (const { reference } of rows) {
    if (seen.has(reference)) {
      throw new Error(`${reference}: reference appears more than once`);
    }
    seen.add(reference);
  }
  return rows;
}

/** Adds only missing orders, so running it again never undoes staff changes. */
export async function seedOrders(db: PrismaClient, rows: SeedRow[]) {
  return db.$transaction(async (tx) => {
    const existing = await tx.order.findMany({ select: { reference: true } });
    const known = new Set(existing.map((order) => order.reference));
    const missing = rows.filter((row) => !known.has(row.reference));
    if (missing.length > 0) await tx.order.createMany({ data: missing });
    return { added: missing.length, skipped: rows.length - missing.length };
  });
}
