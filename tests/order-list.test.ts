import { readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GET } from "../app/api/orders/route";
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

beforeEach(async () => {
  vi.stubEnv("TODAY", undefined);
  testDb = createTestDb();
  await seedOrders(testDb.db, seedRows);
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await testDb.cleanUp();
});

function get(query = "") {
  return GET(new Request(`http://localhost/api/orders${query}`));
}

async function list(query = "") {
  const response = await get(query);
  expect(response.status).toBe(200);
  return (await response.json()) as OrderListResponse;
}

async function references(query: string) {
  return (await list(query)).orders.map((order) => order.reference);
}

test("lists all 12 orders by reference with the agreed dates and flags", async () => {
  const { today, orders } = await list();
  expect(today).toBe("2027-01-11");
  expect(
    orders.map(({ reference, dueDate, flag }) => [reference, dueDate, flag]),
  ).toEqual([
    ["PT-1001", "2027-01-07", "LATE"],
    ["PT-1002", "2027-01-11", "AT_RISK"],
    ["PT-1003", "2027-01-12", "AT_RISK"],
    ["PT-1004", "2027-01-18", "ON_TRACK"],
    ["PT-1005", "2026-12-30", "DELIVERED"],
    ["PT-1006", "2027-01-15", "ON_TRACK"],
    ["PT-1007", "2027-01-13", "AT_RISK"],
    ["PT-1008", "2027-01-13", "AT_RISK"],
    ["PT-1009", "2027-01-06", "LATE"],
    ["PT-1010", "2027-01-08", "LATE"],
    ["PT-1011", "2027-01-22", "ON_TRACK"],
    ["PT-1012", "2027-01-08", "LATE"],
  ]);
});

test("returns only the agreed fields and is never cached", async () => {
  const response = await get();
  expect(response.headers.get("cache-control")).toBe("no-store");
  const { orders } = (await response.json()) as OrderListResponse;
  for (const order of orders) {
    expect(Object.keys(order).sort()).toEqual([
      "dueDate", "duplicateOf", "flag", "heldFrom", "id", "neededBy", "receivedOn", "reference", "service", "stage", "version",
    ]);
  }
});

test.each([
  ["?stage=ON_HOLD&flag=LATE", ["PT-1009"]],
  ["?stage=ISSUED&flag=AT_RISK", []],
  ["?stage=ON_HOLD", ["PT-1004", "PT-1009"]],
  ["?flag=LATE", ["PT-1001", "PT-1009", "PT-1010", "PT-1012"]],
  ["?flag=DELIVERED", ["PT-1005"]],
])("filters %s", async (query, expected) => {
  expect(await references(query)).toEqual(expected);
});

test.each([
  "?stage=LOST",
  "?stage=received",
  "?stage=",
  "?flag=URGENT",
  "?stage=ON_HOLD&flag=ALL",
  "?stage=ON_HOLD&stage=LOST",
  "?stage=LOST&stage=ON_HOLD",
  "?flag=LATE&flag=URGENT",
  "?flag=URGENT&flag=LATE",
])("answers 400 to %s", async (query) => {
  const response = await get(query);
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({
    error: expect.stringMatching(/must be (one of|given once)/),
  });
});

test.each([null, "2027-01-05", "2027-03-01"])(
  "a customer date of %s does not move the due date",
  async (neededBy) => {
    const deadlines = async () =>
      (await list()).orders.map(({ reference, dueDate, flag }) => [reference, dueDate, flag]);
    const before = await deadlines();
    await testDb.db.order.updateMany({ data: { neededBy } });
    expect(await deadlines()).toEqual(before);
  },
);

test("flags follow the configured business date", async () => {
  vi.stubEnv("TODAY", "2027-01-25");
  const { today, orders } = await list("?flag=LATE");
  expect(today).toBe("2027-01-25");
  expect(orders).toHaveLength(11);
});
