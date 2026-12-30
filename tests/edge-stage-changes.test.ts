import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { POST } from "../app/api/orders/[id]/actions/route";
import { GET as GET_HISTORY } from "../app/api/orders/[id]/history/route";
import { GET as GET_ORDER } from "../app/api/orders/[id]/route";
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

beforeEach(async () => {
  vi.stubEnv("TODAY", "2027-01-11");
  testDb = createTestDb();
  await seedOrders(testDb.db, seedRows);
});
afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  await testDb.cleanUp();
});

function find(reference: string) {
  return testDb.db.order.findUniqueOrThrow({
    where: { reference },
    include: { events: { orderBy: { sequence: "asc" } } },
  });
}

/** Sends exactly this change, as a browser tab holding that version would. */
async function send(id: string, body: Record<string, unknown>) {
  const response = await POST(
    new Request(`http://localhost/api/orders/${id}/actions`, {
      method: "POST",
      body: JSON.stringify({ actor: "Asha", ...(body.action === "hold" && { reasonType: "INTERNAL" }), ...body }),
    }),
    { params: Promise.resolve({ id }) },
  );
  return response.status;
}

/** Reads the order first, as somebody who has just refreshed the page would. */
async function act(reference: string, body: Record<string, unknown>) {
  const { id, version } = await find(reference);
  return send(id, { expectedVersion: version, ...body });
}

async function readScreenData(reference: string) {
  const { id } = await find(reference);
  const request = new Request(`http://localhost/api/orders/${id}`);
  const context = { params: Promise.resolve({ id }) };
  const { order } = await (await GET_ORDER(request, context)).json();
  const { events } = await (await GET_HISTORY(request, context)).json();
  return { order, events };
}

describe("old tabs and repeated requests", () => {
  test("a tab opened before a hold and resume is refused, although the stage looks the same again", async () => {
    const opened = await find("PT-1003");
    expect(await act("PT-1003", { action: "hold", reason: "Waiting" })).toBe(200);
    expect(await act("PT-1003", { action: "resume" })).toBe(200);
    const now = await find("PT-1003");
    expect(now.stage).toBe(opened.stage);

    const stale = { action: "advance", expectedVersion: opened.version };
    expect(await send(opened.id, stale)).toBe(409);
    expect(await find("PT-1003")).toEqual(now);
  });

  test("sending the same change again after a lost answer moves the order only once", async () => {
    const { id, version } = await find("PT-1003");
    const request = { action: "advance", expectedVersion: version };
    expect(await send(id, request)).toBe(200);
    expect(await send(id, request)).toBe(409);
    const after = await find("PT-1003");
    expect(after.stage).toBe("DOCS_CHECKED");
    expect(after.events).toHaveLength(1);
  });
});

describe("several people working at once", () => {
  test("changes to different orders at the same moment are all saved, each with its own event", async () => {
    const work = [
      ["PT-1001", "ISSUED"],
      ["PT-1002", "SUBMITTED"],
      ["PT-1003", "DOCS_CHECKED"],
      ["PT-1010", "DELIVERED"],
      ["PT-1012", "SUBMITTED"],
    ];
    const statuses = await Promise.all(
      work.map(([reference]) => act(reference, { action: "advance", actor: `for ${reference}` })),
    );
    expect(statuses).toEqual([200, 200, 200, 200, 200]);
    for (const [reference, stage] of work) {
      expect(await find(reference)).toMatchObject({
        stage,
        version: 1,
        events: [{ sequence: 1, toStage: stage, actor: `for ${reference}` }],
      });
    }
  });

  test("after repeated races on one order its history is an unbroken chain ending at its stage", async () => {
    // Each round two people act on the same version. Only one can win. Whoever
    // wins, four rounds never take the order past its last stage.
    for (let round = 0; round < 4; round += 1) {
      const { id, version, stage } = await find("PT-1003");
      const [first, second] = stage === "ON_HOLD"
        ? [{ action: "resume" }, { action: "resume" }]
        : [{ action: "hold", reason: `Round ${round}` }, { action: "advance" }];
      const statuses = await Promise.all([
        send(id, { ...first, actor: "Asha", expectedVersion: version }),
        send(id, { ...second, actor: "Ravi", expectedVersion: version }),
      ]);
      expect(statuses.sort()).toEqual([200, 409]);
    }

    const { events, ...order } = await find("PT-1003");
    expect(events.map((event) => event.sequence)).toEqual([1, 2, 3, 4]);
    expect(order).toMatchObject({ version: 4, lastEventSequence: 4 });
    let stage = "RECEIVED";
    for (const event of events) {
      expect(event.fromStage).toBe(stage);
      stage = event.toStage;
    }
    expect(order.stage).toBe(stage);
  });

  test("changing one of two identical orders leaves the other one alone", async () => {
    const twin = await find("PT-1008");
    expect(await act("PT-1007", { action: "hold", reason: "Possible duplicate" })).toBe(200);
    expect(await find("PT-1007")).toMatchObject({ stage: "ON_HOLD", version: 1 });
    expect(await find("PT-1008")).toEqual(twin);
  });
});

describe("holds over the life of an order", () => {
  test("a second hold at a later stage uses its own stage and reason, not those of the first", async () => {
    await act("PT-1003", { action: "hold", reason: "Scan unreadable" });
    await act("PT-1003", { action: "resume" });
    await act("PT-1003", { action: "advance" });
    await act("PT-1003", { action: "hold", reason: "Fee unpaid" });
    expect(await find("PT-1003")).toMatchObject({
      stage: "ON_HOLD",
      heldFrom: "DOCS_CHECKED",
      holdReason: "Fee unpaid",
    });

    await act("PT-1003", { action: "resume" });
    const { order, events } = await readScreenData("PT-1003");
    expect(order).toMatchObject({ stage: "DOCS_CHECKED", heldFrom: null, holdReason: null });
    // Both reasons stay in the history after the order has moved on.
    expect(events.map((event: { reason: string | null }) => event.reason)).toEqual([
      null, "Fee unpaid", null, null, "Scan unreadable",
    ]);
  });

  test("the hold reason supplied with a seeded order disappears from the details once it resumes", async () => {
    expect((await readScreenData("PT-1004")).order.holdReason).toBe("Passport scan unreadable");
    expect(await act("PT-1004", { action: "resume" })).toBe(200);
    expect((await readScreenData("PT-1004")).order).toMatchObject({
      stage: "RECEIVED", heldFrom: null, holdReason: null,
    });
  });
});

describe("what the history keeps", () => {
  test("if the computer's clock is set back, the latest change is still listed first", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime("2027-01-11T10:00:00Z");
    await act("PT-1003", { action: "advance", actor: "First" });
    vi.setSystemTime("2027-01-11T09:00:00Z");
    await act("PT-1003", { action: "advance", actor: "Second" });

    const { events } = await readScreenData("PT-1003");
    expect(events).toMatchObject([
      { actor: "Second", toStage: "SUBMITTED", atUtc: "2027-01-11T09:00:00.000Z" },
      { actor: "First", toStage: "DOCS_CHECKED", atUtc: "2027-01-11T10:00:00.000Z" },
    ]);
  });

  test("accents, emoji, quotes, markup and line breaks are kept exactly as typed", async () => {
    const actor = "Zoë O’Neil-Nuñez 李";
    const reason = "Name reads \"D'Souza\" <b>not</b> Dsouza; 50% paid 📄\nAsked again; DROP TABLE \"Order\"";
    expect(await act("PT-1003", { action: "hold", actor, reason })).toBe(200);
    const { order, events } = await readScreenData("PT-1003");
    expect(order.holdReason).toBe(reason);
    expect(events).toMatchObject([{ actor, reason }]);
  });

  test("the newest event always matches the counter in the details, so the screen shows no false warning", async () => {
    const steps = [
      { action: "hold", reason: "Waiting" },
      { action: "resume" },
      { action: "advance" },
      { action: "advance" },
      { action: "advance" },
      { action: "advance" },
    ];
    for (const step of steps) {
      expect(await act("PT-1003", step)).toBe(200);
      // A refused change must not move the counter either.
      expect(await act("PT-1003", { ...step, expectedVersion: 0 })).toBe(409);
      const { order, events } = await readScreenData("PT-1003");
      expect(events[0].sequence).toBe(order.lastEventSequence);
      expect(events[0].toStage).toBe(order.stage);
    }
  });
});
