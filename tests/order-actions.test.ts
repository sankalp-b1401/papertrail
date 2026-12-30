import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { POST } from "../app/api/orders/[id]/actions/route";
import { GET as GET_HISTORY } from "../app/api/orders/[id]/history/route";
import { GET } from "../app/api/orders/[id]/route";
import { formatDateTime } from "../lib/labels";
import { parseSeedRows, seedOrders } from "../lib/seed";
import { createTestDb } from "./test-db";

let testDb: ReturnType<typeof createTestDb>;

// The routes open the app's own database, so point them at the test copy.
vi.mock("../lib/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/db")>()),
  getDb: () => testDb.db,
}));

const seedRows = parseSeedRows(
  JSON.parse(readFileSync(new URL("../orders.json", import.meta.url), "utf8")),
);
/** One seeded order at each stage. PT-1009 has no hold reason. */
const RECEIVED = "PT-1003";
const DOCS_CHECKED = "PT-1002";
const SUBMITTED = "PT-1001";
const ISSUED = "PT-1010";
const DELIVERED = "PT-1005";
const ON_HOLD = "PT-1004";
const ON_HOLD_NO_REASON = "PT-1009";

beforeEach(async () => {
  vi.stubEnv("TODAY", undefined);
  testDb = createTestDb();
  await seedOrders(testDb.db, seedRows);
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await testDb.cleanUp();
});

function find(reference: string) {
  return testDb.db.order.findUniqueOrThrow({
    where: { reference },
    include: { events: { orderBy: { sequence: "asc" } } },
  });
}

function context(id: string) {
  return { params: Promise.resolve({ id }) };
}

/** Sends text as it is, or anything else as JSON. */
function post(id: string, body: unknown) {
  return POST(
    new Request(`http://localhost/api/orders/${id}/actions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    context(id),
  );
}

async function act(reference: string, change: Record<string, unknown>) {
  const { id, version } = await find(reference);
  const type = change.action === "hold" && { reasonType: "INTERNAL" };
  return post(id, { actor: "Asha", expectedVersion: version, ...type, ...change });
}

async function readAll() {
  return {
    orders: await testDb.db.order.findMany({ orderBy: { id: "asc" } }),
    events: await testDb.db.orderEvent.findMany(),
  };
}

/** Runs a request that must fail, and proves neither table changed. */
async function expectRejected(status: number, send: () => Promise<Response>) {
  const before = await readAll();
  const response = await send();
  expect(response.status).toBe(status);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({ error: expect.any(String) });
  expect(await readAll()).toEqual(before);
}

describe("allowed changes", () => {
  test("hold, resume and advance save the order and one event each", async () => {
    const startedAt = Date.now();
    const hold = await act(RECEIVED, {
      action: "hold",
      actor: "  Asha ",
      reason: "  Scan unreadable ",
    });
    expect(hold.status).toBe(200);
    const { id } = await find(RECEIVED);
    expect(await hold.json()).toEqual({
      order: { id, version: 1, reference: RECEIVED, stage: "ON_HOLD" },
    });
    expect(await find(RECEIVED)).toMatchObject({
      stage: "ON_HOLD",
      stageSince: "2027-01-11",
      heldFrom: "RECEIVED",
      holdReason: "Scan unreadable",
      version: 1,
      lastEventSequence: 1,
    });

    vi.stubEnv("TODAY", "2027-01-12");
    expect((await act(RECEIVED, { action: "resume", actor: "Ravi" })).status).toBe(200);
    expect(await find(RECEIVED)).toMatchObject({
      stage: "RECEIVED",
      stageSince: "2027-01-12",
      heldFrom: null,
      holdReason: null,
      version: 2,
      lastEventSequence: 2,
    });

    vi.stubEnv("TODAY", "2027-01-13");
    expect((await act(RECEIVED, { action: "advance", actor: "Meera" })).status).toBe(200);
    const { events, ...order } = await find(RECEIVED);
    expect(order).toMatchObject({
      stage: "DOCS_CHECKED",
      stageSince: "2027-01-13",
      heldFrom: null,
      holdReason: null,
      version: 3,
      lastEventSequence: 3,
    });
    expect(events.map(({ atUtc: _atUtc, ...event }) => event)).toEqual([
      { orderId: id, sequence: 1, action: "hold", fromStage: "RECEIVED", toStage: "ON_HOLD", actor: "Asha", reason: "Scan unreadable", reasonType: "INTERNAL" },
      { orderId: id, sequence: 2, action: "resume", fromStage: "ON_HOLD", toStage: "RECEIVED", actor: "Ravi", reason: null, reasonType: null },
      { orderId: id, sequence: 3, action: "advance", fromStage: "RECEIVED", toStage: "DOCS_CHECKED", actor: "Meera", reason: null, reasonType: null },
    ]);
    // Events use the real clock, not the business date.
    for (const { atUtc } of events) {
      expect(atUtc.getTime()).toBeGreaterThanOrEqual(startedAt);
      expect(atUtc.getTime()).toBeLessThanOrEqual(Date.now());
    }

    await act(DOCS_CHECKED, { action: "advance" });
    expect((await find(DOCS_CHECKED)).events.map((e) => e.sequence)).toEqual([1]);
    expect(await testDb.db.orderEvent.count()).toBe(4);
  });

  test("an order advances one stage at a time until it is delivered", async () => {
    const stages: string[] = [];
    for (let step = 0; step < 4; step += 1) {
      expect((await act(RECEIVED, { action: "advance" })).status).toBe(200);
      stages.push((await find(RECEIVED)).stage);
    }
    expect(stages).toEqual(["DOCS_CHECKED", "SUBMITTED", "ISSUED", "DELIVERED"]);
    await expectRejected(409, () => act(RECEIVED, { action: "advance" }));
  });

  test.each([
    [RECEIVED, "RECEIVED"],
    [DOCS_CHECKED, "DOCS_CHECKED"],
    [SUBMITTED, "SUBMITTED"],
    [ISSUED, "ISSUED"],
  ])("%s can be held and returns to %s", async (reference, stage) => {
    await act(reference, { action: "hold", reason: "Waiting" });
    expect(await find(reference)).toMatchObject({ stage: "ON_HOLD", heldFrom: stage });
    await act(reference, { action: "resume" });
    expect(await find(reference)).toMatchObject({ stage, heldFrom: null, holdReason: null });
  });

  test.each(["INTERNAL", "CUSTOMER"])(
    "a hold saves the type %s, and only its history keeps it after the order resumes",
    async (reasonType) => {
      await act(RECEIVED, { action: "hold", reason: "Waiting", reasonType });
      expect(await find(RECEIVED)).toMatchObject({ holdReasonType: reasonType, events: [{ reasonType }] });
      await act(RECEIVED, { action: "resume" });
      expect(await find(RECEIVED)).toMatchObject({
        holdReasonType: null,
        events: [{ reasonType }, { reasonType: null }],
      });
    },
  );

  test("PT-1009 resumes to Documents checked although it has no reason", async () => {
    expect((await act(ON_HOLD_NO_REASON, { action: "resume" })).status).toBe(200);
    expect(await find(ON_HOLD_NO_REASON)).toMatchObject({
      stage: "DOCS_CHECKED",
      heldFrom: null,
      holdReason: null,
      version: 1,
      events: [{ sequence: 1, action: "resume", reason: null }],
    });
  });
});

describe("moves the saved stage does not allow", () => {
  test.each([
    ["a second hold", ON_HOLD, { action: "hold", reason: "Again" }],
    ["advancing while held", ON_HOLD, { action: "advance" }],
    ["resuming an active order", SUBMITTED, { action: "resume" }],
    ["advancing a delivered order", DELIVERED, { action: "advance" }],
    ["holding a delivered order", DELIVERED, { action: "hold", reason: "Late" }],
    ["resuming a delivered order", DELIVERED, { action: "resume" }],
  ])("409 for %s", async (_name, reference, change) => {
    await expectRejected(409, () => act(reference, change));
  });

  test.each([null, "DELIVERED", "ON_HOLD", "LOST"])(
    "409 for resuming an order held from %s",
    async (heldFrom) => {
      await testDb.db.order.update({
        where: { reference: ON_HOLD },
        data: { heldFrom },
      });
      await expectRejected(409, () => act(ON_HOLD, { action: "resume" }));
    },
  );

  test("409 for every action on an unknown saved stage", async () => {
    await testDb.db.order.update({
      where: { reference: RECEIVED },
      data: { stage: "LOST" },
    });
    await expectRejected(409, () => act(RECEIVED, { action: "advance" }));
    await expectRejected(409, () => act(RECEIVED, { action: "resume" }));
    await expectRejected(409, () => act(RECEIVED, { action: "hold", reason: "x" }));
  });
});

describe("malformed requests", () => {
  test.each<[string, Record<string, unknown>]>([
    ["no action", {}],
    ["an unknown action", { action: "skip" }],
    ["an action of the wrong type", { action: ["advance"] }],
    ["no name", { action: "advance", actor: undefined }],
    ["a blank name", { action: "advance", actor: "   " }],
    ["a name of the wrong type", { action: "advance", actor: 7 }],
    ["a hold without a reason", { action: "hold" }],
    ["a hold with a blank reason", { action: "hold", reason: " \n " }],
    ["a hold with a reason of the wrong type", { action: "hold", reason: {} }],
    ["a hold without a reason type", { action: "hold", reason: "x", reasonType: undefined }],
    ["a hold with an unknown reason type", { action: "hold", reason: "x", reasonType: "customer" }],
    ["a hold with a reason type of the wrong kind", { action: "hold", reason: "x", reasonType: ["INTERNAL"] }],
    ["a reason type on a resume", { action: "resume", reasonType: "INTERNAL" }],
    ["a reason on an advance", { action: "advance", reason: "x" }],
    ["a null reason on an advance", { action: "advance", reason: null }],
    ["no version", { action: "advance", expectedVersion: undefined }],
    ["a null version", { action: "advance", expectedVersion: null }],
    ["a text version", { action: "advance", expectedVersion: "0" }],
    ["a negative version", { action: "advance", expectedVersion: -1 }],
    ["a fractional version", { action: "advance", expectedVersion: 0.5 }],
    ["an unsafe version", { action: "advance", expectedVersion: 2 ** 53 }],
    ["a forged skip", { action: "advance", toStage: "DELIVERED" }],
    ["a forged reversal", { action: "advance", stage: "RECEIVED" }],
    ["a forged return stage", { action: "resume", heldFrom: "ISSUED" }],
    ["a forged time", { action: "advance", atUtc: "2020-01-01T00:00:00Z" }],
    ["a forged number", { action: "advance", sequence: 9 }],
    ["a forged counter", { action: "advance", lastEventSequence: 9 }],
  ])("400 for %s", async (_name, change) => {
    await expectRejected(400, () => act(SUBMITTED, change));
  });

  test.each(["", "{", "null", "[]", '"advance"', "7"])(
    "400 for a body of %j",
    async (body) => {
      const { id } = await find(SUBMITTED);
      await expectRejected(400, () => post(id, body));
    },
  );

  test("400 for a malformed ID and 404 for one that does not exist", async () => {
    const body = { action: "advance", actor: "Asha", expectedVersion: 0 };
    await expectRejected(400, () => post(SUBMITTED, body));
    await expectRejected(404, () => post(crypto.randomUUID(), body));
  });
});

describe("competing and failed writes", () => {
  test("409 for an old or future version", async () => {
    await act(SUBMITTED, { action: "advance" });
    await expectRejected(409, () =>
      act(SUBMITTED, { action: "advance", expectedVersion: 0 }),
    );
    await expectRejected(409, () =>
      act(SUBMITTED, { action: "advance", expectedVersion: 5 }),
    );
  });

  test("two requests for one version give one change and one event", async () => {
    const responses = await Promise.all([
      act(SUBMITTED, { action: "advance", actor: "Asha" }),
      act(SUBMITTED, { action: "hold", actor: "Ravi", reason: "Waiting" }),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    const { version, lastEventSequence, stage, events } = await find(SUBMITTED);
    expect({ version, lastEventSequence }).toEqual({ version: 1, lastEventSequence: 1 });
    expect(events).toHaveLength(1);
    expect(events[0].toStage).toBe(stage);
  });

  test("500 without details if the event cannot be saved, and nothing changes", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await testDb.db.$executeRawUnsafe(
      `CREATE TRIGGER fail_insert BEFORE INSERT ON "OrderEvent"
       BEGIN SELECT RAISE(ABORT, 'forced failure'); END`,
    );
    await expectRejected(500, () => act(SUBMITTED, { action: "advance" }));
    expect(log).toHaveBeenCalledOnce();

    await testDb.db.$executeRawUnsafe("DROP TRIGGER fail_insert");
    await act(SUBMITTED, { action: "advance" });
    expect(await find(SUBMITTED)).toMatchObject({
      version: 1,
      events: [{ sequence: 1 }],
    });
  });
});

describe("order details", () => {
  function get(id: string) {
    return GET(new Request(`http://localhost/api/orders/${id}`), context(id));
  }

  test("returns the staff view, exactly these fields", async () => {
    const { id } = await find(ON_HOLD_NO_REASON);
    const response = await get(id);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      order: {
        id,
        duplicateOf: null,
        version: 0,
        reference: "PT-1009",
        service: "POLICE_CERT",
        stage: "ON_HOLD",
        heldFrom: "DOCS_CHECKED",
        holdReason: null,
        holdReasonType: null,
        rejectReason: null,
        stageSince: "2026-12-29",
        receivedOn: "2026-12-23",
        dueDate: "2027-01-06",
        neededBy: "2027-01-20",
        flag: "LATE",
        customerName: "Owen Clarke",
        email: "owen.clarke@example.com",
        lastEventSequence: 0,
      },
    });
  });

  test("400 for a malformed ID and 404 for one that does not exist", async () => {
    expect((await get("PT-1009")).status).toBe(400);
    expect((await get(crypto.randomUUID())).status).toBe(404);
  });
});

describe("order history", () => {
  function getHistory(id: string) {
    return GET_HISTORY(new Request(`http://localhost/api/orders/${id}/history`), context(id));
  }

  async function readHistory(reference: string) {
    const response = await getHistory((await find(reference)).id);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    return (await response.json()).events;
  }

  test("is empty for every seeded order", async () => {
    for (const { reference } of seedRows) expect(await readHistory(reference)).toEqual([]);
  });

  test("lists what changed, who and when, newest first, and writes nothing", async () => {
    await act(RECEIVED, { action: "hold", actor: "Asha", reason: "Scan unreadable", reasonType: "INTERNAL" });
    await act(DOCS_CHECKED, { action: "advance", actor: "Someone else" });
    await act(RECEIVED, { action: "resume", actor: "Ravi" });
    await act(RECEIVED, { action: "advance", actor: "Meera" });
    const before = await readAll();
    const [first, second, third] = (await find(RECEIVED)).events.map((event) =>
      event.atUtc.toISOString(),
    );

    expect(await readHistory(RECEIVED)).toEqual([
      { sequence: 3, action: "advance", fromStage: "RECEIVED", toStage: "DOCS_CHECKED", actor: "Meera", atUtc: third, reason: null, reasonType: null },
      { sequence: 2, action: "resume", fromStage: "ON_HOLD", toStage: "RECEIVED", actor: "Ravi", atUtc: second, reason: null, reasonType: null },
      { sequence: 1, action: "hold", fromStage: "RECEIVED", toStage: "ON_HOLD", actor: "Asha", atUtc: first, reason: "Scan unreadable", reasonType: "INTERNAL" },
    ]);
    expect(await readAll()).toEqual(before);
  });

  test("sorts by number, not by text or time", async () => {
    for (let round = 0; round < 6; round += 1) {
      await act(SUBMITTED, { action: "hold", reason: "Waiting" });
      await act(SUBMITTED, { action: "resume" });
    }
    await testDb.db.orderEvent.updateMany({ data: { atUtc: new Date(0) } });
    const events: { sequence: number }[] = await readHistory(SUBMITTED);
    expect(events.map((event) => event.sequence)).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
  });

  test("400 for a malformed ID and 404 for one that does not exist", async () => {
    expect((await getHistory(RECEIVED)).status).toBe(400);
    expect((await getHistory(crypto.randomUUID())).status).toBe(404);
  });

  test("shows the time of a change in UTC", () => {
    expect(formatDateTime("2026-12-30T23:05:59.999Z")).toBe("30 Dec 2026, 23:05 UTC");
  });
});
