import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { GET } from "../app/api/orders/route";
import { performAction } from "../lib/order-actions";
import type { OrderListResponse } from "../lib/order-list";
import { parseSeedRows, seedOrders } from "../lib/seed";
import { createTestDb } from "./test-db";

let testDb: ReturnType<typeof createTestDb>;

// The route opens the app's own database, so point it at the test copy.
vi.mock("../lib/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/db")>()),
  getDb: () => testDb.db,
}));

const seedRows = parseSeedRows(
  JSON.parse(readFileSync(new URL("../orders.json", import.meta.url), "utf8")),
);

beforeEach(() => {
  testDb = createTestDb();
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await testDb.cleanUp();
});

async function listOn(today: string, query = "") {
  vi.stubEnv("TODAY", today);
  const response = await GET(new Request(`http://localhost/api/orders${query}`));
  expect(response.status).toBe(200);
  return ((await response.json()) as OrderListResponse).orders;
}

async function deadlineOn(today: string, reference: string) {
  const order = (await listOn(today)).find((item) => item.reference === reference);
  return [order?.dueDate, order?.flag];
}

async function change(reference: string, action: "advance" | "hold", today: string) {
  const { id, version } = await testDb.db.order.findUniqueOrThrow({ where: { reference } });
  const reason = action === "hold" ? "Waiting" : null;
  await performAction(testDb.db, id, { action, actor: "Asha", expectedVersion: version, reason, reasonType: reason && "INTERNAL" }, today);
}

describe("deadlines as the days pass", () => {
  beforeEach(() => seedOrders(testDb.db, seedRows));

  // Both days have the same two working days ahead: Monday 11 and Tuesday 12.
  test.each(["2027-01-09", "2027-01-10"])(
    "on the weekend day %s, at risk means due by Tuesday and Friday's work is late",
    async (today) => {
      expect(await deadlineOn(today, "PT-1012")).toEqual(["2027-01-08", "LATE"]);
      expect(await deadlineOn(today, "PT-1002")).toEqual(["2027-01-11", "AT_RISK"]);
      expect(await deadlineOn(today, "PT-1003")).toEqual(["2027-01-12", "AT_RISK"]);
      expect(await deadlineOn(today, "PT-1007")).toEqual(["2027-01-13", "ON_TRACK"]);
    },
  );

  test("an order goes from on track to at risk to late without anyone changing it", async () => {
    // Received on Saturday 2 January, so its ten working days start on Monday.
    const flags = [];
    for (const today of ["2027-01-12", "2027-01-13", "2027-01-15", "2027-01-16"]) {
      flags.push(await deadlineOn(today, "PT-1006"));
    }
    expect(flags).toEqual([
      ["2027-01-15", "ON_TRACK"],
      ["2027-01-15", "AT_RISK"],
      ["2027-01-15", "AT_RISK"],
      ["2027-01-15", "LATE"],
    ]);
  });

  test("a late order put on hold stays in the late list", async () => {
    await change("PT-1012", "hold", "2027-01-11");
    const late = await listOn("2027-01-11", "?flag=LATE&stage=ON_HOLD");
    expect(late.map((order) => order.reference)).toEqual(["PT-1009", "PT-1012"]);
  });

  test("a late order leaves the late list when it is delivered and keeps its due date", async () => {
    await change("PT-1010", "advance", "2027-01-11");
    const late = await listOn("2027-01-11", "?flag=LATE");
    expect(late.map((order) => order.reference)).not.toContain("PT-1010");
    expect(await deadlineOn("2027-01-11", "PT-1010")).toEqual(["2027-01-08", "DELIVERED"]);
  });
});

describe("importing the file", () => {
  test("if saving one order fails, none of the others are left behind and a second run adds all 12", async () => {
    const { db } = testDb;
    await db.$executeRawUnsafe(
      `CREATE TRIGGER fail_insert BEFORE INSERT ON "Order" WHEN NEW.reference = 'PT-1006'
       BEGIN SELECT RAISE(ABORT, 'forced failure'); END`,
    );
    await expect(seedOrders(db, seedRows)).rejects.toThrow();
    expect(await db.order.count()).toBe(0);

    await db.$executeRawUnsafe("DROP TRIGGER fail_insert");
    expect(await seedOrders(db, seedRows)).toEqual({ added: 12, skipped: 0 });
  });

  test("the app starting again after a day's work keeps every stage, version and event", async () => {
    const { db } = testDb;
    await seedOrders(db, seedRows);
    await change("PT-1003", "hold", "2027-01-11");
    await change("PT-1010", "advance", "2027-01-11");
    const read = () => db.order.findMany({ include: { events: true }, orderBy: { reference: "asc" } });
    const before = await read();
    expect(await seedOrders(db, seedRows)).toEqual({ added: 0, skipped: 12 });
    expect(await read()).toEqual(before);
  });
});
