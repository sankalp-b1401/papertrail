import { afterEach, beforeEach, describe, expect, test } from "vitest";
import {
  changeOrder,
  InvalidOrderChangeError,
  type OrderChange,
  StaleOrderError,
} from "../lib/change-order";
import { createTestDb } from "./test-db";

let testDb: ReturnType<typeof createTestDb>;
beforeEach(() => {
  testDb = createTestDb();
});
afterEach(() => testDb.cleanUp());

function createOrder(reference: string, version = 0) {
  return testDb.db.order.create({
    data: {
      reference,
      customerName: "Test Customer",
      email: "test@example.com",
      service: "APOSTILLE",
      receivedOn: "2027-01-04",
      stage: "RECEIVED",
      stageSince: "2027-01-04",
      version,
    },
  });
}

const active = { stageSince: "2027-01-11", heldFrom: null, holdReason: null, holdReasonType: null, rejectReason: null };
// Every event uses the same instant, so only the sequence can order them.
const atUtc = new Date("2027-01-11T09:00:00Z");

// The three moves below follow each other: RECEIVED -> ON_HOLD -> RECEIVED ->
// DOCS_CHECKED.
function holdChange(orderId: string, expectedVersion: number, actor = "Asha") {
  return {
    orderId,
    expectedVersion,
    next: {
      stage: "ON_HOLD",
      stageSince: "2027-01-11",
      heldFrom: "RECEIVED",
      holdReason: "Scan unreadable",
      holdReasonType: "CUSTOMER",
      rejectReason: null,
    },
    event: {
      action: "hold",
      fromStage: "RECEIVED",
      actor,
      atUtc,
      reason: "Scan unreadable",
      reasonType: "CUSTOMER",
    },
  } satisfies OrderChange;
}

function hold(orderId: string, expectedVersion: number, actor?: string) {
  return changeOrder(testDb.db, holdChange(orderId, expectedVersion, actor));
}

function resume(orderId: string, expectedVersion: number, actor = "Ravi") {
  return changeOrder(testDb.db, {
    orderId,
    expectedVersion,
    next: { stage: "RECEIVED", ...active },
    event: { action: "resume", fromStage: "ON_HOLD", actor, atUtc, reason: null, reasonType: null },
  });
}

function advance(orderId: string, expectedVersion: number, actor = "Meera") {
  return changeOrder(testDb.db, {
    orderId,
    expectedVersion,
    next: { stage: "DOCS_CHECKED", ...active },
    event: { action: "advance", fromStage: "RECEIVED", actor, atUtc, reason: null, reasonType: null },
  });
}

async function readAll() {
  return {
    orders: await testDb.db.order.findMany({ orderBy: { reference: "asc" } }),
    events: await testDb.db.orderEvent.findMany({
      orderBy: [{ orderId: "asc" }, { sequence: "asc" }],
    }),
  };
}

test("saves the new state and its event together", async () => {
  const { id } = await createOrder("A");
  const { order, event } = await hold(id, 0);

  expect(order).toMatchObject({
    stage: "ON_HOLD",
    stageSince: "2027-01-11",
    heldFrom: "RECEIVED",
    holdReason: "Scan unreadable",
    holdReasonType: "CUSTOMER",
    rejectReason: null,
    version: 1,
    lastEventSequence: 1,
  });
  expect(event).toEqual({
    orderId: id,
    sequence: 1,
    action: "hold",
    fromStage: "RECEIVED",
    toStage: "ON_HOLD",
    actor: "Asha",
    atUtc,
    reason: "Scan unreadable",
    reasonType: "CUSTOMER",
  });
  expect(await readAll()).toEqual({ orders: [order], events: [event] });
});

test("orders number their events separately: A1, B1, A2, B2", async () => {
  const a = await createOrder("A");
  const b = await createOrder("B", 7);

  const saved = [
    await hold(a.id, 0),
    await hold(b.id, 7),
    await resume(a.id, 1),
    await resume(b.id, 8),
  ];
  expect(
    saved.map(({ order, event }) => [
      order.reference,
      event.sequence,
      event.action,
      order.version,
    ]),
  ).toEqual([
    ["A", 1, "hold", 1],
    ["B", 1, "hold", 8],
    ["A", 2, "resume", 2],
    ["B", 2, "resume", 9],
  ]);
});

test("a write without an event leaves the numbering alone", async () => {
  const { id } = await createOrder("A");
  await hold(id, 0);
  const corrected = await testDb.db.order.update({
    where: { id },
    data: { email: "new@example.com", version: { increment: 1 } },
  });
  expect(corrected).toMatchObject({ version: 2, lastEventSequence: 1 });
  expect((await resume(id, 2)).event.sequence).toBe(2);
});

test("history reads newest first even when the times are equal", async () => {
  const { id } = await createOrder("A");
  await hold(id, 0);
  await resume(id, 1);
  await advance(id, 2);

  const history = await testDb.db.orderEvent.findMany({
    where: { orderId: id },
    orderBy: { sequence: "desc" },
  });
  expect(
    history.map((event) => [event.action, event.fromStage, event.toStage]),
  ).toEqual([
    ["advance", "RECEIVED", "DOCS_CHECKED"],
    ["resume", "ON_HOLD", "RECEIVED"],
    ["hold", "RECEIVED", "ON_HOLD"],
  ]);
});

test("a stale version or unknown order writes nothing and uses no number", async () => {
  const { id } = await createOrder("A");
  await hold(id, 0);
  const before = await readAll();

  await expect(hold(id, 0)).rejects.toThrow(StaleOrderError);
  await expect(hold(crypto.randomUUID(), 0)).rejects.toThrow(StaleOrderError);
  expect(await readAll()).toEqual(before);
  expect((await resume(id, 1)).event.sequence).toBe(2);
});

test("only one of several competing writes succeeds", async () => {
  const { id } = await createOrder("A");
  const results = await Promise.allSettled(
    ["Asha", "Ravi", "Meera"].map((actor) => hold(id, 0, actor)),
  );

  const failures = results.filter((result) => result.status === "rejected");
  expect(failures).toHaveLength(2);
  for (const { reason } of failures) {
    expect(reason).toBeInstanceOf(StaleOrderError);
  }
  const { orders, events } = await readAll();
  expect(orders[0]).toMatchObject({ version: 1, lastEventSequence: 1 });
  expect(events).toHaveLength(1);
});

test("a failed event insert undoes the change and its number is reused", async () => {
  const { db } = testDb;
  const { id } = await createOrder("A");
  await hold(id, 0);
  const before = await readAll();

  await db.$executeRawUnsafe(
    `CREATE TRIGGER fail_insert BEFORE INSERT ON "OrderEvent"
     BEGIN SELECT RAISE(ABORT, 'forced failure'); END`,
  );
  // Prisma reports an aborting trigger as a constraint error.
  await expect(resume(id, 1)).rejects.toMatchObject({ code: "P2003" });
  expect(await readAll()).toEqual(before);

  await db.$executeRawUnsafe("DROP TRIGGER fail_insert");
  expect(await resume(id, 1)).toMatchObject({
    order: { version: 2, lastEventSequence: 2 },
    event: { sequence: 2 },
  });
});

test("ignores numbers smuggled in by a caller", async () => {
  const { id } = await createOrder("A");
  const smuggled = { version: 50, lastEventSequence: 50, sequence: 50 };
  const change = holdChange(id, 0);
  const { order, event } = await changeOrder(testDb.db, {
    ...change,
    next: { ...change.next, ...smuggled },
    event: { ...change.event, ...smuggled },
  });
  expect(order).toMatchObject({ version: 1, lastEventSequence: 1 });
  expect(event.sequence).toBe(1);
});

// Prisma drops an undefined filter, so an unchecked call could match every
// order at version 0, or skip the version check.
describe("malformed values that types cannot stop at runtime", () => {
  const badValues: [string, Record<string, unknown>][] = [
    ["orderId undefined", { orderId: undefined }],
    ["orderId null", { orderId: null }],
    ["orderId empty", { orderId: "" }],
    ["orderId that is a reference", { orderId: "A" }],
    ["orderId that is not version 4", { orderId: "6ba7b810-9dad-11d1-80b4-00c04fd430c8" }],
    ["orderId with extra text", { orderId: `${crypto.randomUUID()}\n` }],
    ["orderId as a filter object", { orderId: { not: "" } }],
    ["expectedVersion undefined", { expectedVersion: undefined }],
    ["expectedVersion null", { expectedVersion: null }],
    ["expectedVersion negative", { expectedVersion: -1 }],
    ["expectedVersion fractional", { expectedVersion: 0.5 }],
    ["expectedVersion NaN", { expectedVersion: Number.NaN }],
    ["expectedVersion as text", { expectedVersion: "0" }],
    ["expectedVersion as a filter object", { expectedVersion: { gte: 0 } }],
    ["both undefined", { orderId: undefined, expectedVersion: undefined }],
  ];

  async function expectNothingWritten(
    makeChange: (orderId: string) => Record<string, unknown>,
  ) {
    const { id } = await createOrder("A");
    await createOrder("B");
    await createOrder("C");
    const before = await readAll();

    const error = await changeOrder(
      testDb.db,
      makeChange(id) as OrderChange,
    ).catch((reason: unknown) => reason);
    expect(await readAll()).toEqual(before);
    expect(error).toBeInstanceOf(InvalidOrderChangeError);

    expect((await hold(id, 0)).event.sequence).toBe(1);
  }

  test.each(badValues)("rejects %s", (_name, change) =>
    expectNothingWritten((id) => ({ ...holdChange(id, 0), ...change })),
  );

  test.each(["orderId", "expectedVersion"])(
    "rejects a change with no %s key",
    (key) =>
      expectNothingWritten((id) => {
        const change: Record<string, unknown> = holdChange(id, 0);
        delete change[key];
        return change;
      }),
  );

  // Without this, a resume could silently keep the old hold details.
  test.each(["stage", "stageSince", "heldFrom", "holdReason", "holdReasonType", "rejectReason"])(
    "rejects a new state with %s undefined",
    (field) =>
      expectNothingWritten((id) => {
        const change = holdChange(id, 0);
        return { ...change, next: { ...change.next, [field]: undefined } };
      }),
  );
});
