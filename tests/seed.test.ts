import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { changeOrder } from "../lib/change-order";
import { parseSeedRows, seedOrders } from "../lib/seed";
import { createTestDb, UUID_V4 } from "./test-db";

const source: Record<string, unknown>[] = JSON.parse(
  readFileSync(new URL("../orders.json", import.meta.url), "utf8"),
);

function withChange(reference: string, change: Record<string, unknown>) {
  return source.map((row) =>
    row.reference === reference ? { ...row, ...change } : row,
  );
}

describe("reading the file", () => {
  test("accepts all 12 orders and keeps the missing hold reason", () => {
    const rows = parseSeedRows(source);
    expect(rows).toHaveLength(12);
    expect(rows.find((row) => row.reference === "PT-1009")).toMatchObject({
      stage: "ON_HOLD",
      heldFrom: "DOCS_CHECKED",
      holdReason: null,
    });
  });

  test.each([
    ["impossible date", { receivedOn: "2027-02-30" }, /PT-1002: receivedOn/],
    ["wrong date format", { neededBy: "13/01/2027" }, /PT-1002: neededBy/],
    ["unknown stage", { stage: "LOST" }, /PT-1002: stage/],
    ["unknown service", { service: "VISA" }, /PT-1002: service/],
    ["missing email", { email: undefined }, /PT-1002: email/],
    ["hold without a prior stage", { stage: "ON_HOLD" }, /PT-1002: heldFrom/],
    [
      "hold from Delivered",
      { stage: "ON_HOLD", heldFrom: "DELIVERED" },
      /PT-1002: heldFrom/,
    ],
    ["hold data on an active order", { holdReason: "x" }, /PT-1002: holdReason/],
    ["duplicate after tidying", { reference: " pt-1001 " }, /PT-1001: .*once/],
  ])("rejects %s and names the order", (_name, change, message) => {
    expect(() => parseSeedRows(withChange("PT-1002", change))).toThrow(message);
  });
});

describe("writing to the database", () => {
  let testDb: ReturnType<typeof createTestDb>;
  beforeEach(() => {
    testDb = createTestDb();
  });
  afterEach(() => testDb.cleanUp());

  test("running twice adds 12 orders once, with no events", async () => {
    const { db } = testDb;
    const rows = parseSeedRows(source);
    expect(await seedOrders(db, rows)).toEqual({ added: 12, skipped: 0 });
    expect(await seedOrders(db, rows)).toEqual({ added: 0, skipped: 12 });
    expect(await db.order.count()).toBe(12);
    expect(await db.orderEvent.count()).toBe(0);
    expect(await db.order.count({ where: { lastEventSequence: 0 } })).toBe(12);

    // Same customer and service, but two separate orders.
    const pair = { reference: { in: ["PT-1007", "PT-1008"] } };
    expect(await db.order.count({ where: pair })).toBe(2);
    expect(
      await db.order.findFirst({
        where: { reference: "PT-1003", email: "mei.tanaka@example.com" },
      }),
    ).not.toBeNull();
  });

  test("restores a missing order without touching an edited one", async () => {
    const { db } = testDb;
    const rows = parseSeedRows(source);
    await seedOrders(db, rows);
    const { id } = await db.order.findUniqueOrThrow({
      where: { reference: "PT-1001" },
    });
    const { order, event } = await changeOrder(db, {
      orderId: id,
      expectedVersion: 0,
      next: {
        stage: "ISSUED",
        stageSince: "2027-01-11",
        heldFrom: null,
        holdReason: null,
        holdReasonType: null,
        rejectReason: null,
      },
      event: {
        action: "advance",
        fromStage: "SUBMITTED",
        actor: "Asha",
        atUtc: new Date("2027-01-11T09:00:00Z"),
        reason: null,
        reasonType: null,
      },
    });
    await db.order.delete({ where: { reference: "PT-1002" } });

    expect(await seedOrders(db, rows)).toEqual({ added: 1, skipped: 11 });
    expect(
      await db.order.findUnique({
        where: { reference: "PT-1001" },
        include: { events: true },
      }),
    ).toEqual({ ...order, events: [event] });
  });

  test("each order gets one UUIDv4 that repeat seeding never changes", async () => {
    const { db } = testDb;
    const readIds = async () => {
      const orders = await db.order.findMany({
        select: { reference: true, id: true },
      });
      return new Map(orders.map(({ reference, id }) => [reference, id]));
    };
    await seedOrders(db, parseSeedRows(source));
    const ids = await readIds();
    expect(new Set(ids.values()).size).toBe(12);
    for (const id of ids.values()) expect(id).toMatch(UUID_V4);

    // An untidy spelling of the same reference is still the same order.
    const untidy = withChange("PT-1001", { reference: " pt-1001 " });
    expect(await seedOrders(db, parseSeedRows(untidy))).toEqual({
      added: 0,
      skipped: 12,
    });
    expect(await readIds()).toEqual(ids);
  });
});
